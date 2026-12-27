from hashlib import sha256
from io import BytesIO
from typing import Literal

from fastapi import APIRouter, Request, Response
from PIL import Image
from pydantic import Field

from bird_business.chat_cards import history_line, same_card, save_card
from bird_business.chat_metadata import FEATURES as CHAT_FEATURES
from bird_business.chat_metadata import same_reply, save_reply
from bird_business.chat_push import cancel_waiting, enqueue_reminders
from bird_business.community import DB, ROOT, Member, conflict, limited
from bird_business.community_models import Input, Key, Message
from bird_business.community_store import member_card, now, one, relationship, uid
from bird_business.social import reachable, registered
from bird_common.errors import ServiceError

router = APIRouter(prefix=ROOT + "/groups", tags=["birding-groups"])


def group_event(db, room, actor, kind, detail):
    key, stamp = uid("event"), now()
    nickname = member_card(db, actor)["nickname"]
    body = nickname + (" 修改了群头像" if kind == "avatar" else " 将群名称改为「" + detail + "」")
    db.execute("INSERT INTO group_messages VALUES(?,?,?,?,?,?)", (key, room, actor, body, stamp, key))
    db.execute("INSERT INTO group_events VALUES(?,?,?,?,?)", (key, room, kind, actor, detail))
    enqueue_reminders(db, key, "group", actor, room)
    return key


class RenameGroup(Input):
    name: str = Field(min_length=1, max_length=40)
    expectedName: str = Field(min_length=1, max_length=40)


@router.put("/{room}/name")
def rename_group(room: str, body: RenameGroup, database: DB, owner: Member):
    with database.transaction() as db:
        membership(db, room, owner)
        group = one(db, "SELECT name FROM bird_groups WHERE id=? AND owner=?", room, owner)
        if group["name"] == body.name:
            return {"name": body.name}
        if group["name"] != body.expectedName:
            raise conflict()
        db.execute("UPDATE bird_groups SET name=? WHERE id=?", (body.name, room))
        event = group_event(db, room, owner, "name", body.name)
        return {"name": body.name, "event": event}


class NewGroup(Input):
    name: str = Field(min_length=1, max_length=40)
    reference: Key


def membership(db, room, owner, state="joined"):
    return one(db, "SELECT * FROM group_members WHERE room=? AND member=? AND state=?", room, owner, state)


@router.post("", status_code=201)
def create(body: NewGroup, database: DB, owner: Member):
    with database.transaction() as db:
        registered(db, owner)
        old = db.execute(
            "SELECT id,name FROM bird_groups WHERE owner=? AND ref=?", (owner, body.reference)
        ).fetchone()
        if old:
            if old["name"] != body.name:
                raise conflict()
            return {"id": old["id"]}
        limited(db, "bird_groups", "owner", owner, 10)
        room, stamp = uid("group"), now()
        db.execute(
            "INSERT INTO bird_groups VALUES(?,?,?,?,?)", (room, owner, body.name, stamp, body.reference)
        )
        db.execute("INSERT INTO group_members VALUES(?,?,'joined',?,?,?)", (room, owner, owner, stamp, stamp))
        return {"id": room}


VISIBLE = (
    "(EXISTS (SELECT 1 FROM group_events e WHERE e.message=m.id) OR "
    "NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.owner=:owner AND b.member=m.sender) "
    "OR (b.member=:owner AND b.owner=m.sender)))"
)


@router.get("")
def rooms(database: DB, owner: Member):
    with database.transaction() as db:
        rows = db.execute(
            "SELECT r.id,r.name,r.created,g.joined,g.state,COALESCE(a.version,'') avatarVersion,"
            "EXISTS(SELECT 1 FROM chat_mutes "
            "WHERE owner=:owner "
            "AND kind='group' AND target=r.id) muted,(SELECT count(*) FROM group_messages m "
            "WHERE m.room=r.id AND m.sender!=:owner AND m.created>g.seen AND g.state='joined' AND "
            + VISIBLE
            + ") unread "
            "FROM group_members g JOIN bird_groups r ON g.room=r.id "
            "LEFT JOIN group_avatars a ON a.room=r.id WHERE g.member=:owner "
            "ORDER BY r.created DESC",
            {"owner": owner},
        )
        items = []
        for row in rows:
            item = dict(row)
            if item["state"] == "joined":
                last = db.execute(
                    "SELECT id,sender,body,created FROM group_messages m WHERE room=:room "
                    "AND created>=:joined AND " + VISIBLE + " ORDER BY created DESC,id DESC LIMIT 1",
                    dict(room=item["id"], joined=item["joined"], owner=owner),
                ).fetchone()
                item["memberCount"] = db.execute(
                    "SELECT count(*) FROM group_members WHERE room=? AND state='joined'", (item["id"],)
                ).fetchone()[0]
                item["lastMessage"] = (
                    {**history_line(db, last, owner), "nickname": member_card(db, last["sender"])["nickname"]}
                    if last
                    else None
                )
            items.append(item)
        items.sort(
            key=lambda item: (item.get("lastMessage") or {}).get("created", item["created"]), reverse=True
        )
        return {"items": items}


@router.put("/{room}/invites/{peer}")
def invite(room: str, peer: str, database: DB, owner: Member):
    with database.transaction() as db:
        one(db, "SELECT id FROM bird_groups WHERE id=? AND owner=?", room, owner)
        reachable(db, owner, peer)
        if relationship(db, owner, peer) != "friends":
            raise ServiceError("FRIENDS_ONLY", "invite mutual friends", 403)
        if db.execute("SELECT count(*) FROM group_members WHERE room=?", (room,)).fetchone()[0] >= 100:
            raise conflict()
        db.execute("INSERT OR IGNORE INTO group_members VALUES(?,?,'invited',?,'','')", (room, peer, owner))
        return {"invited": True}


@router.put("/{room}/membership/{action}")
def join_or_leave(
    room: str, action: Literal["accept", "decline", "leave", "disband"], database: DB, owner: Member
):
    with database.transaction() as db:
        group = one(db, "SELECT owner FROM bird_groups WHERE id=?", room)
        membership(db, room, owner, "invited" if action in {"accept", "decline"} else "joined")
        if action == "accept":
            stamp = now()
            db.execute(
                "UPDATE group_members SET state='joined',joined=?,seen=? WHERE room=? AND member=?",
                (stamp, stamp, room, owner),
            )
        elif action == "disband" and group["owner"] == owner:
            for table in ("chat_replies", "chat_reactions", "message_attachments"):
                db.execute(
                    f"DELETE FROM {table} WHERE message IN (SELECT id FROM group_messages WHERE room=?)",
                    (room,),
                )
            db.execute(
                "DELETE FROM chat_cards WHERE message IN (SELECT id FROM group_messages WHERE room=?)",
                (room,),
            )
            for member in db.execute("SELECT member FROM group_members WHERE room=?", (room,)).fetchall():
                cancel_waiting(db, member[0], "group", room)
            for table in ("chat_subscriptions", "chat_mutes"):
                db.execute(f"DELETE FROM {table} WHERE kind='group' AND target=?", (room,))
            db.execute("DELETE FROM group_avatars WHERE room=?", (room,))
            db.execute("DELETE FROM group_members WHERE room=?", (room,))
            db.execute("DELETE FROM group_events WHERE room=?", (room,))
            db.execute("DELETE FROM group_messages WHERE room=?", (room,))
            db.execute("DELETE FROM bird_groups WHERE id=?", (room,))
        elif action in {"decline", "leave"} and group["owner"] != owner:
            cancel_waiting(db, owner, "group", room)
            for table in ("chat_subscriptions", "chat_mutes"):
                db.execute(f"DELETE FROM {table} WHERE kind='group' AND target=? AND owner=?", (room, owner))
            db.execute("DELETE FROM group_members WHERE room=? AND member=?", (room, owner))
        else:
            raise conflict()
        return {"ok": True}


def group_line(db, row, owner):
    card = member_card(db, row["sender"])
    return {
        **history_line(db, row, owner),
        "nickname": card["nickname"],
        "avatar": card["avatar"],
        "frame": card.get("frame", ""),
    }


@router.get("/{room}")
def history(room: str, database: DB, owner: Member, before: str = "", before_id: str = ""):
    with database.transaction() as db:
        joined = membership(db, room, owner)["joined"]
        group = one(
            db,
            "SELECT r.id,r.name,r.owner,COALESCE(a.version,'') avatarVersion "
            "FROM bird_groups r LEFT JOIN group_avatars a ON a.room=r.id WHERE r.id=?",
            room,
        )
        rows = db.execute(
            "SELECT id,sender,body,created FROM group_messages m WHERE room=:room AND created>=:joined "
            "AND (:before='' OR created<:before OR (created=:before AND id<:before_id)) AND "
            + VISIBLE
            + " ORDER BY created DESC, id DESC LIMIT 61",
            dict(room=room, joined=joined, before=before, before_id=before_id, owner=owner),
        ).fetchall()
        members = db.execute("SELECT member FROM group_members WHERE room=? AND state='joined'", (room,))
        return {
            **dict(group),
            "features": CHAT_FEATURES,
            "hasMore": len(rows) > 60,
            "canEditAvatar": group["owner"] == owner,
            "members": [member_card(db, row[0]) for row in members],
            "items": [group_line(db, row, owner) for row in reversed(rows[:60])],
        }


@router.put("/{room}/read/{message}")
def mark_read(room: str, message: str, database: DB, owner: Member):
    with database.transaction() as db:
        membership(db, room, owner)
        stamp = one(db, "SELECT created FROM group_messages WHERE room=? AND id=?", room, message)[0]
        db.execute(
            "UPDATE group_members SET seen=max(seen,?) WHERE room=? AND member=?", (stamp, room, owner)
        )
        return {"read": True}


@router.post("/{room}/messages", status_code=201)
def send(room: str, body: Message, database: DB, owner: Member, request: Request):
    if body.card and body.card.kind == "book" and getattr(request.state, "android_books", True) is False:
        raise ServiceError("BOOK_CONSENT", "pair again with journal access", 403)
    with database.transaction() as db:
        membership(db, room, owner)
        old = db.execute(
            "SELECT * FROM group_messages WHERE sender=? AND ref=?", (owner, body.reference)
        ).fetchone()
        if old:
            if (
                old["room"] != room
                or old["body"] != body.body
                or not same_card(db, old["id"], body.card)
                or not same_reply(db, old["id"], body.replyTo)
            ):
                raise conflict()
            return {"id": old["id"]}
        limited(db, "group_messages", "sender", owner, 120)
        key = uid("gmsg")
        stamp = now()
        db.execute(
            "INSERT INTO group_messages VALUES(?,?,?,?,?,?)",
            (key, room, owner, body.body, stamp, body.reference),
        )
        save_card(db, key, owner, body.card)
        save_reply(db, key, body.replyTo, owner, "group", room)
        enqueue_reminders(db, key, "group", owner, room)
        recipients = [
            r[0] for r in db.execute("SELECT member FROM group_members WHERE room=?", (room,)).fetchall()
        ]
    hub = getattr(request.app.state, "realtime", None)
    if hub is not None:
        hub.publish(
            recipients,
            {
                "type": "chat.message",
                "kind": "group",
                "room": room,
                "messageId": key,
                "sender": owner,
                "created": stamp,
            },
        )
    return {"id": key}


class GroupAvatar(Input):
    media: str = Field(pattern=r"^[a-f0-9]{64}$")
    expectedVersion: str = Field(default="", pattern=r"^(?:[a-f0-9]{64})?$")


@router.put("/{room}/avatar")
def set_avatar(room: str, body: GroupAvatar, database: DB, owner: Member):
    with database.transaction() as db:
        membership(db, room, owner)
        one(db, "SELECT id FROM bird_groups WHERE id=? AND owner=?", room, owner)
        photo = one(db, "SELECT jpeg FROM photos WHERE id=? AND owner=?", body.media, owner)[0]
        with Image.open(BytesIO(photo)) as source:
            if source.width != source.height:
                raise ServiceError("AVATAR_SQUARE_REQUIRED", "crop a square avatar first", 422)
            image = source.convert("RGB")
            image.thumbnail((512, 512))
            output = BytesIO()
            image.save(output, "JPEG", quality=88, exif=b"")
        data = output.getvalue()
        version = sha256(data).hexdigest()
        old = db.execute("SELECT version FROM group_avatars WHERE room=?", (room,)).fetchone()
        current = old[0] if old else ""
        if current != version and current != body.expectedVersion:
            raise ServiceError("AVATAR_CHANGED", "group avatar changed; refresh before applying", 409)
        db.execute(
            "INSERT INTO group_avatars VALUES(?,?,?,?) ON CONFLICT(room) DO UPDATE SET "
            "jpeg=excluded.jpeg,version=excluded.version,updated=excluded.updated",
            (room, data, version, now()),
        )
        if current != version:
            group_event(db, room, owner, "avatar", version)
        return {"avatarVersion": version}


@router.get("/{room}/avatar/{version}")
def avatar(room: str, version: str, database: DB, owner: Member):
    with database.transaction() as db:
        # Invited people can see the selected group identity, never its message history.
        one(
            db,
            "SELECT member FROM group_members WHERE room=? AND member=? AND state IN ('joined','invited')",
            room,
            owner,
        )
        data = one(db, "SELECT jpeg FROM group_avatars WHERE room=? AND version=?", room, version)[0]
        return Response(data, media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})
