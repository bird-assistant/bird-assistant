"""Scoped preview/playback for normalized forum, reply and conversation media."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from bird_business import media_studio_store as m
from bird_business.community import DB, Member, public_reader
from bird_business.community_store import one

router = APIRouter(prefix=m.ROOT, tags=["media-studio"])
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


@router.get("/sent")
def sent(database: DB, owner: Member, offset: Annotated[int, Query(ge=0, le=10000)] = 0):
    with database.transaction() as db:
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
