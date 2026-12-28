"""Scoped preview/playback for normalized forum, reply and conversation media."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi import Path as APIPath
from pydantic import BaseModel, ConfigDict, Field

from bird_business import media_studio_store as m
from bird_business.community import DB, Member, public_reader
from bird_business.community_store import one


def no_store(response: Response):
    response.headers.update({"Cache-Control": "private,no-store", "Vary": "Authorization"})


router = APIRouter(prefix=m.ROOT, tags=["media-studio"], dependencies=[Depends(no_store)])
PublicOwner = Annotated[str | None, Depends(public_reader)]
Plural = Literal["messages", "replies", "posts"]


class End(BaseModel):
    model_config = ConfigDict(extra="forbid")
    owner: str = Field(pattern=r"^bird_[a-f0-9]{32}$")


@router.get("/capabilities")
def capabilities(owner: Member, request: Request):
    m.guard_upload(request, owner)
    from bird_business.post_clips import enabled

    return {
        "version": 1,
        "owner": owner,
        "maxItems": 3,
        "multiClipPosts": True,
        "replyClips": True,
        "conversationMedia": True,
        "senderWithdrawal": True,
        "clipsEnabled": enabled(request.app.state.settings),
        "videoSeconds": 10,
        "audioSeconds": 60,
        "photoBytes": 24 * 1024 * 1024,
        "clipBytes": 16 * 1024 * 1024,
    }


@router.get("/context")
def context(
    kind: Literal["post", "reply", "chat", "group"],
    owner: Member,
    database: DB,
    target: str = "",
    parent: str | None = None,
):
    with database.transaction() as db:
        return {
            "kind": kind,
            "target": target,
            "parent": parent,
            "label": m.context(db, kind, target, owner, parent),
            "owner": owner,
        }


class Receipt(End):
    kind: Literal["post", "reply", "chat", "group"]
    target: str = Field(max_length=128)
    request: dict


@router.post("/receipts")
def receipt(body: Receipt, database: DB, owner: Member, response: Response):
    """Owner-only exact-request reconciliation also works after a group leave/block."""

    from bird_business.chat_cards import same_card
    from bird_business.community import conflict
    from bird_business.community_models import Message, Reply, Submit

    m.expected_owner(body.owner, owner)
    response.headers.update({"Cache-Control": "private,no-store", "Vary": "Authorization"})
    model = {"post": Submit, "reply": Reply, "chat": Message, "group": Message}[body.kind]
    from pydantic import ValidationError

    try:
        data = model.model_validate(body.request)
    except ValidationError as exc:
        raise m.ServiceError("INVALID_RECEIPT", "回执请求格式不可读，原记录保留。", 422) from exc
    with database.transaction() as db:
        if body.kind == "post":
            row = db.execute(
                "SELECT id,status FROM publications WHERE owner=? AND preview=? AND channel='post'",
                (owner, data.preview),
            ).fetchone()
        elif body.kind == "reply":
            row = db.execute(
                "SELECT * FROM replies WHERE owner=? AND ref=?", (owner, data.reference)
            ).fetchone()
            if row:
                photos = [
                    v[0]
                    for v in db.execute(
                        "SELECT media FROM reply_media WHERE reply=? ORDER BY position", (row["id"],)
                    )
                ]
                clips = [
                    v[0]
                    for v in db.execute(
                        "SELECT clip FROM reply_clips WHERE reply=? ORDER BY position", (row["id"],)
                    )
                ]
                if (row["post"], row["body"], row["parent"], photos, clips) != (
                    body.target,
                    data.body,
                    data.parentId,
                    data.media,
                    data.clips,
                ):
                    raise conflict()
        else:
            table = "messages" if body.kind == "chat" else "group_messages"
            destination = "recipient" if body.kind == "chat" else "room"
            row = db.execute(
                f"SELECT * FROM {table} WHERE sender=? AND ref=?", (owner, data.reference)
            ).fetchone()
            if row and (
                row[destination] != body.target
                or row["body"] != data.body
                or not same_card(db, row["id"], data.card)
            ):
                # A removed message still has an authoritative sender-owned receipt.
                removed = db.execute(
                    "SELECT 1 FROM decisions WHERE target=? AND status='report_removed'", (row["id"],)
                ).fetchone()
                if not removed or row[destination] != body.target:
                    raise conflict()
        return {
            "found": bool(row),
            **(
                {"id": row["id"], "status": row["status"] if body.kind in {"post", "reply"} else "sent"}
                if row
                else {}
            ),
        }


@router.get("/owned/photos/{identifier}")
def owner_photo(
    identifier: Annotated[str, APIPath(min_length=1, max_length=128)],
    request: Request,
    response: Response,
    database: DB,
    owner: Member,
):
    from bird_business.community_models import MediaItem

    m.guard_upload(request, owner)
    response.headers.update({"Cache-Control": "private,no-store", "Vary": "Authorization"})
    with database.transaction() as db:
        return m.bind(db, MediaItem(kind="photo", id=identifier), owner)


@router.get("/sent")
def sent(
    database: DB, owner: Member, offset: Annotated[int, Query(ge=0, le=10000)] = 0, details: bool = False
):
    with database.transaction() as db:
        if details:
            # Keep legacy paging order unchanged. Never include names, bodies, or a
            # downloadable path in this list. Viewing an item checks membership anew.
            rows = db.execute(
                "SELECT a.message, COALESCE(d.created,g.created,'') AS sent_at "
                "FROM message_attachments a "
                "LEFT JOIN messages d ON d.id=a.message AND d.sender=a.owner "
                "LEFT JOIN group_messages g ON g.id=a.message AND g.sender=a.owner "
                "WHERE a.owner=? AND a.position=0 ORDER BY sent_at DESC,a.message DESC LIMIT 21 OFFSET ?",
                (owner, offset),
            ).fetchall()
            items = []
            for key, created in rows[:20]:
                parts = db.execute(
                    "SELECT kind FROM message_attachments "
                    "WHERE message=? AND owner=? AND state='active' ORDER BY position",
                    (key, owner),
                ).fetchall()
                item = m.message_summary(db, key, owner)
                items.append({**item, "created": created, "kinds": [part[0] for part in parts]})
            return {"items": items, "more": len(rows) > 20}
        rows = db.execute(
            "SELECT DISTINCT message FROM message_attachments "
            "WHERE owner=? ORDER BY message DESC LIMIT 21 OFFSET ?",
            (owner, offset),
        ).fetchall()
        return {"items": [m.message_summary(db, row[0], owner) for row in rows[:20]], "more": len(rows) > 20}


@router.delete("/messages/{identifier}")
def withdraw(identifier: str, body: End, database: DB, owner: Member):
    m.expected_owner(body.owner, owner)
    with database.transaction() as db:
        one(db, "SELECT message FROM message_attachments WHERE message=? AND owner=?", identifier, owner)
        db.execute(
            "UPDATE message_attachments SET state='withdrawn',metadata='{}' WHERE message=? AND owner=?",
            (identifier, owner),
        )
        from bird_business.chat_push import cancel_message

        cancel_message(db, identifier)
        return {"withdrawn": True, **m.message_summary(db, identifier, owner)}


@router.get("/{plural}/{identifier}")
def inspect(
    plural: Plural, identifier: str, request: Request, response: Response, database: DB, owner: PublicOwner
):
    response.headers.update({"Cache-Control": "private,no-store", "Vary": "Authorization"})
    if plural == "messages" and owner is None:
        raise m.missing()
    if owner:
        m.guard_upload(request, owner)
    with database.transaction() as db:
        return m.manifest(db, plural, identifier, owner)


@router.get("/{plural}/{identifier}/items/{position}/{part}")
def attachment(
    plural: Plural,
    identifier: str,
    position: int,
    part: Literal["media", "poster"],
    request: Request,
    database: DB,
    owner: PublicOwner,
):
    if plural == "messages" and owner is None:
        raise m.missing()
    if owner:
        m.guard_upload(request, owner)
    with database.transaction() as db:
        selected, value = m.media(db, plural, identifier, position, owner)
        if selected["kind"] == "photo":
            if part != "media":
                raise m.missing()
            return Response(
                value,
                media_type="image/jpeg",
                headers={
                    "Cache-Control": "private,no-store",
                    "X-Content-Type-Options": "nosniff",
                    "Vary": "Authorization",
                },
            )
        from bird_business.post_clips import reply

        return reply(value, None if part == "media" else "poster", request)
