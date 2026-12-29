"""Ordered private message attachments and moderated reply/post media references."""

import hashlib
import json
from io import BytesIO

from PIL import Image

from bird_business.chat_metadata import message_access
from bird_business.community_store import blocked, encode, member_card, missing, one, relationship
from bird_common.errors import ServiceError

SCHEMA = """
CREATE TABLE IF NOT EXISTS message_attachments(
 message TEXT NOT NULL,position INTEGER NOT NULL,owner TEXT NOT NULL,kind TEXT NOT NULL,
 resource TEXT NOT NULL,metadata TEXT NOT NULL,state TEXT NOT NULL,PRIMARY KEY(message,position));
CREATE INDEX IF NOT EXISTS message_attachment_owner ON message_attachments(owner,position,message);
CREATE INDEX IF NOT EXISTS message_attachment_resources ON message_attachments(resource,owner,state);
CREATE TABLE IF NOT EXISTS reply_clips(reply TEXT NOT NULL,position INTEGER NOT NULL,
 clip TEXT NOT NULL,metadata TEXT NOT NULL,PRIMARY KEY(reply,position));
"""
ROOT = "/api/v1/community/media-studio"


def install(db):
    db.executescript(SCHEMA)


def expected_owner(expected, owner):
    if expected != owner:
        raise ServiceError("MEDIA_ACCOUNT_CHANGED", "当前鸟友号已变化，请重新核对；原稿与原件保留。", 409)


def guard_upload(request, owner):
    value = request.headers.get("x-media-owner")
    if value is not None:
        expected_owner(value, owner)


def context(db, kind, target, owner, parent=None):
    if not db.execute("SELECT 1 FROM profiles WHERE member=?", (owner,)).fetchone():
        raise ServiceError("REGISTRATION_REQUIRED", "请先完成鸟友号资料。", 403)
    if kind == "post":
        if target or parent:
            raise missing()
        return "新讨论帖 · 人工审核后公开"
    if kind == "chat":
        if blocked(db, owner, target) or target == owner:
            raise missing()
        peer = one(db, "SELECT dm FROM profiles WHERE member=?", target)
        if peer[0] == "friends" and relationship(db, owner, target) != "friends":
            raise ServiceError("FRIENDS_ONLY", "对方只接收好友私信。", 403)
        return member_card(db, target)["nickname"]
    if kind == "group":
        row = one(
            db,
            "SELECT g.name FROM bird_groups g JOIN group_members m ON m.room=g.id "
            "WHERE g.id=? AND m.member=? AND m.state='joined'",
            target,
            owner,
        )
        return row[0]
    if kind == "reply":
        post = one(
            db, "SELECT display FROM publications WHERE id=? AND channel='post' AND status='approved'", target
        )
        if parent:
            one(db, "SELECT id FROM replies WHERE id=? AND post=? AND status='approved'", parent, target)
        return json.loads(post[0]).get("title") or "讨论回复 · 人工审核后公开"
    raise missing()


def bind(db, item, owner):
    kind, identifier = item.kind, item.id
    if kind == "photo":
        jpeg = one(db, "SELECT jpeg FROM photos WHERE id=? AND owner=?", identifier, owner)[0]
        with Image.open(BytesIO(jpeg)) as image:
            width, height = image.size
        return {
            "id": identifier,
            "kind": kind,
            "bytes": len(jpeg),
            "width": width,
            "height": height,
            "duration": 0,
            "sha256": hashlib.sha256(jpeg).hexdigest(),
        }
    from bird_business.post_clips import bind as bind_clip

    value = bind_clip(db, identifier, owner)
    if value["kind"] != kind:
        raise ServiceError("MEDIA_KIND", "媒体类型与已核对副本不同。", 422)
    return value


def bind_message(db, message, owner, card):
    expected_owner(card.owner, owner)
    values = [bind(db, item, owner) for item in card.items]
    for index, value in enumerate(values):
        db.execute(
            "INSERT INTO message_attachments VALUES(?,?,?,?,?,?,'active')",
            (message, index, owner, value["kind"], value["id"], encode(value)),
        )
    return {
        "kind": "media",
        "id": message,
        "title": "媒体附件 · " + str(len(values)) + " 份",
        "count": len(values),
        "available": True,
        "hasPhoto": False,
    }


def message_summary(db, message, owner):
    rows = db.execute("SELECT owner,state FROM message_attachments WHERE message=?", (message,)).fetchall()
    count = sum(r["state"] == "active" for r in rows)
    return {
        "kind": "media",
        "id": message,
        "title": "媒体附件 · " + str(count) + " 份" if count else "附件已撤回",
        "count": count,
        "available": bool(count),
        "owned": bool(rows and rows[0]["owner"] == owner),
        "hasPhoto": False,
        "canForward": False,
    }


def descriptor(value, plural, identifier, position):
    return {
        **{k: value[k] for k in ("kind", "duration", "bytes", "width", "height", "sha256")},
        "scope": plural,
        "target": identifier,
        "position": position,
        "path": f"{ROOT}/{plural}/{identifier}/items/{position}/media",
    }


def manifest(db, plural, identifier, owner=None, staff=False):
    if plural == "messages":
        if staff:
            one(db, "SELECT 1 FROM reports WHERE target=?", identifier)
            table = "messages" if identifier.startswith("msg_") else "group_messages"
            message = one(db, f"SELECT sender FROM {table} WHERE id=?", identifier)
        else:
            message = message_access(db, identifier, owner, interact=True)
        rows = db.execute(
            "SELECT * FROM message_attachments WHERE message=? AND state='active' ORDER BY position",
            (identifier,),
        ).fetchall()
        values = [(row["position"], json.loads(row["metadata"])) for row in rows]
        title, owned = "鸟友媒体附件", message["sender"] == owner
    elif plural == "replies":
        row = one(
            db,
            "SELECT r.*,p.status post_status FROM replies r JOIN publications p ON p.id=r.post WHERE r.id=?",
            identifier,
        )
        if (row["post_status"] != "approved" or row["status"] != "approved") and (
            not staff or row["status"] != "pending"
        ):
            raise missing()
        if owner and blocked(db, owner, row["owner"]):
            raise missing()
        values = [
            (r["position"], json.loads(r["metadata"]))
            for r in db.execute("SELECT * FROM reply_clips WHERE reply=? ORDER BY position", (identifier,))
        ]
        title, owned = "回复中的音视频", row["owner"] == owner
    else:
        row = one(db, "SELECT * FROM publications WHERE id=? AND channel='post'", identifier)
        if row["status"] != "approved" and (not staff or row["status"] != "pending"):
            raise missing()
        if owner and blocked(db, owner, row["owner"]):
            raise missing()
        values = list(enumerate(json.loads(row["display"]).get("clips", [])))
        title, owned = "讨论中的音视频", row["owner"] == owner
    return {
        "title": title,
        "owned": owned,
        "items": [descriptor(v, plural, identifier, i) for i, v in values],
    }


def media(db, plural, identifier, position, owner=None, staff=False):
    info = manifest(db, plural, identifier, owner, staff)
    selected = next((item for item in info["items"] if item["position"] == position), None)
    if selected is None:
        raise missing()
    if plural == "messages":
        row = one(
            db,
            "SELECT resource,owner FROM message_attachments "
            "WHERE message=? AND position=? AND state='active'",
            identifier,
            position,
        )
        resource, source_owner = row["resource"], row["owner"]
    elif plural == "replies":
        row = one(
            db,
            "SELECT c.clip,r.owner FROM reply_clips c JOIN replies r ON r.id=c.reply "
            "WHERE c.reply=? AND c.position=?",
            identifier,
            position,
        )
        resource, source_owner = row[0], row[1]
    else:
        row = one(db, "SELECT owner,display FROM publications WHERE id=?", identifier)
        resource, source_owner = json.loads(row["display"])["clips"][position]["id"], row["owner"]
    if selected["kind"] == "photo":
        data = one(db, "SELECT jpeg FROM photos WHERE id=? AND owner=?", resource, source_owner)[0]
        if len(data) != selected["bytes"] or hashlib.sha256(data).hexdigest() != selected["sha256"]:
            raise missing()
        return selected, data
    row = one(db, "SELECT * FROM forum_clips WHERE id=? AND owner=?", resource, source_owner)
    if json.loads(row["metadata"])["sha256"] != selected["sha256"]:
        raise missing()
    return selected, row


def clip_in_use(db, identifier, owner):
    if db.execute(
        "SELECT 1 FROM message_attachments a JOIN chat_cards c ON c.message=a.message "
        "WHERE a.resource=? AND a.owner=? AND a.state='active' LIMIT 1",
        (identifier, owner),
    ).fetchone():
        return True
    if db.execute(
        "SELECT 1 FROM reply_clips c JOIN replies r ON r.id=c.reply WHERE c.clip=? "
        "AND r.owner=? AND r.status IN ('pending','approved') LIMIT 1",
        (identifier, owner),
    ).fetchone():
        return True
    return bool(
        db.execute(
            "SELECT 1 FROM publications p,json_each(p.display,'$.clips') j "
            "WHERE p.owner=? AND p.status IN ('pending','approved') "
            "AND json_extract(j.value,'$.id')=? LIMIT 1",
            (owner, identifier),
        ).fetchone()
        or db.execute(
            "SELECT 1 FROM previews p,json_each(p.payload,'$.post.clips') j WHERE p.owner=? "
            "AND julianday(p.created)>julianday('now','-30 minutes') "
            "AND json_extract(j.value,'$.id')=? "
            "AND NOT EXISTS(SELECT 1 FROM publications x WHERE x.preview=p.id) LIMIT 1",
            (owner, identifier),
        ).fetchone()
    )
