"""Conversation-scoped quotes and one replaceable reaction per member/message."""

import json

from bird_business.community_store import blocked, member_card, missing, now, one
from bird_common.errors import ServiceError

FEATURES = {
    "conversationMedia": 1,
    "messageReplies": 1,
    "messageReactions": 1,
    "chatThumbnails": 1,
    "typedForwardCards": 2,
}
REACTIONS = ("like", "love", "laugh", "wow", "sad", "bird")


def message_access(db, message, owner, *, interact=False):
    row = db.execute("SELECT * FROM messages WHERE id=?", (message,)).fetchone()
    if row:
        if owner not in (row["sender"], row["recipient"]) or blocked(db, row["sender"], row["recipient"]):
            raise missing()
    else:
        row = one(
            db,
            "SELECT m.* FROM group_messages m JOIN group_members g ON g.room=m.room "
            "WHERE m.id=? AND g.member=? AND g.state='joined' AND m.created>=g.joined",
            message,
            owner,
        )
        if blocked(db, owner, row["sender"]):
            raise missing()
    if interact and (
        db.execute("SELECT 1 FROM group_events WHERE message=?", (message,)).fetchone()
        or db.execute(
            "SELECT 1 FROM decisions WHERE target=? AND status='report_removed'", (message,)
        ).fetchone()
    ):
        raise missing()
    return dict(row)


def same_reply(db, message, target):
    row = db.execute("SELECT target FROM chat_replies WHERE message=?", (message,)).fetchone()
    return (row[0] if row else None) == target


def save_reply(db, message, target, owner, kind, destination):
    if not target:
        return
    row = message_access(db, target, owner, interact=True)
    if kind == "group":
        valid = "room" in row and row["room"] == destination
    else:
        valid = "recipient" in row and {row["sender"], row["recipient"]} == {owner, destination}
    if not valid:
        raise missing()
    db.execute("INSERT INTO chat_replies VALUES(?,?)", (message, target))


def reply_summary(db, message, owner):
    link = db.execute("SELECT target FROM chat_replies WHERE message=?", (message,)).fetchone()
    if not link:
        return None
    unavailable = {"id": link[0], "available": False}
    try:
        row = message_access(db, link[0], owner, interact=True)
    except ServiceError:
        return unavailable
    card = db.execute("SELECT display FROM chat_cards WHERE message=?", (link[0],)).fetchone()
    kind, excerpt = "text", row["body"]
    if card:
        display = json.loads(card[0])
        kind, excerpt = display["kind"], display.get("title", "分享内容")
        if kind == "media":
            from bird_business.media_studio_store import message_summary

            summary = message_summary(db, link[0], owner)
            if not summary["available"]:
                return unavailable
            excerpt = summary["title"]
        if kind == "book":
            from bird_business.book_storage import card_summary

            summary = card_summary(db, display, owner)
            if not summary["available"]:
                return unavailable
            excerpt = summary["title"]
        if kind in {"post", "publication"}:
            post = db.execute(
                "SELECT display FROM publications WHERE id=? AND status='approved'", (display["id"],)
            ).fetchone()
            if not post:
                return unavailable
            excerpt = json.loads(post[0]).get("title") or "公开内容"
    elif excerpt.startswith("[羽迹公开内容] "):
        # Old envelopes remain readable, but wire JSON never becomes quoted text.
        excerpt, kind = "公开内容", "publication"
    return {
        "id": link[0],
        "available": True,
        "sender": row["sender"],
        "nickname": member_card(db, row["sender"])["nickname"],
        "body": excerpt[:160],
        "kind": kind,
    }


def reaction_summary(db, message, owner):
    rows = db.execute(
        "SELECT emoji,count(*) count,max(owner=:owner) mine FROM chat_reactions r "
        "WHERE message=:message AND NOT EXISTS (SELECT 1 FROM blocks b WHERE "
        "(b.owner=:owner AND b.member=r.owner) OR (b.member=:owner AND b.owner=r.owner)) "
        "GROUP BY emoji ORDER BY emoji",
        {"message": message, "owner": owner},
    )
    return [{"emoji": r["emoji"], "count": r["count"], "mine": bool(r["mine"])} for r in rows]


def set_reaction(db, message, owner, emoji):
    message_access(db, message, owner, interact=True)
    if emoji is None:
        db.execute("DELETE FROM chat_reactions WHERE message=? AND owner=?", (message, owner))
    else:
        db.execute(
            "INSERT INTO chat_reactions VALUES(?,?,?,?) ON CONFLICT(message,owner) "
            "DO UPDATE SET emoji=excluded.emoji,created=excluded.created",
            (message, owner, emoji, now()),
        )
    return {"reactions": reaction_summary(db, message, owner)}
