import json
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, SecretStr

from bird_business.admin_data import router as data_router
from bird_business.admin_session import (
    COOKIE,
    LIFETIME,
    Session,
    authenticated,
    authorized_write,
    same_origin,
)
from bird_business.community import (
    DB,
    decide_publication,
    decide_report,
    moderation_photo,
    photo_type,
    review_version,
)
from bird_business.community_models import Decision
from bird_business.community_store import one

router = APIRouter(prefix="/admin", include_in_schema=False)
router.include_router(data_router)
ASSETS = Path(__file__).with_name("admin_web")
STAFF = "web:admin"
PAGE_SIZE = 12
Tab = Literal["observation", "post", "map", "reply", "reports", "history"]
HEADERS = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "default-src 'self'; object-src 'none'; frame-ancestors 'none'; "
    "base-uri 'none'; form-action 'self'",
}


class Login(BaseModel):
    username: str = Field(max_length=64)
    password: SecretStr = Field(min_length=1, max_length=256)


class ReviewDecision(Decision):
    reason: str = Field(default="", max_length=400)


@router.get("/")
def console():
    return FileResponse(ASSETS / "index.html", headers=HEADERS)


@router.get("/assets/{name}")
def asset(name: Literal["console.js", "console.css", "data.js"]):
    return FileResponse(ASSETS / name, headers=HEADERS)


@router.post("/login", dependencies=[Depends(same_origin)])
def login(body: Login, request: Request, response: Response):
    sessions = request.app.state.admin_sessions
    token, session = sessions.login(
        request.client.host if request.client else "local", body.username, body.password.get_secret_value()
    )
    sessions.logout(request.cookies.get(COOKIE, ""))
    response.set_cookie(
        COOKIE, token, max_age=LIFETIME, secure=True, httponly=True, samesite="strict", path="/admin"
    )
    response.headers.update(HEADERS)
    return {"csrf": session.csrf}


@router.get("/session")
def session_info(response: Response, session: Annotated[Session, Depends(authenticated)]):
    response.headers.update(HEADERS)
    return {"csrf": session.csrf}


@router.post("/logout", dependencies=[Depends(authorized_write)])
def logout(request: Request, response: Response):
    request.app.state.admin_sessions.logout(request.cookies.get(COOKIE, ""))
    response.delete_cookie(COOKIE, path="/admin", secure=True, httponly=True, samesite="strict")
    response.headers.update(HEADERS)
    return {"ok": True}


def counts(db):
    total = {"post": 0, "map": 0}
    total.update(
        dict(db.execute("SELECT channel,count(*) FROM publications WHERE status='pending' GROUP BY channel"))
    )
    total["reply"] = db.execute("SELECT count(*) FROM replies WHERE status='pending'").fetchone()[0]
    total["reports"] = db.execute("SELECT count(DISTINCT target) FROM reports").fetchone()[0]
    total["history"] = db.execute("SELECT count(*) FROM decisions").fetchone()[0]
    total["observation"] = db.execute(
        "SELECT count(DISTINCT coalesce(sighting,preview,id)) FROM publications WHERE status='pending'"
    ).fetchone()[0]
    return total


def grouped_observations(db, offset):
    groups = db.execute(
        "SELECT coalesce(sighting,preview,id) group_id FROM publications WHERE status='pending' "
        "GROUP BY group_id ORDER BY min(created),group_id LIMIT ? OFFSET ?",
        (PAGE_SIZE, offset),
    )
    items = []
    for group in groups:
        rows = db.execute(
            "SELECT p.*,f.reason FROM publications p LEFT JOIN review_feedback f ON p.id=f.target "
            "WHERE coalesce(p.sighting,p.preview,p.id)=? ORDER BY p.created DESC,p.channel",
            (group[0],),
        )
        channels = [
            {
                **publication_row(row),
                "channel": row["channel"],
                "status": row["status"],
                "reason": row["reason"],
            }
            for row in rows
        ]
        items.append({"id": group[0], "channels": channels})
    return items


def publication_row(row):
    display = json.loads(row["display"])
    return {
        "id": row["id"],
        "created": row["created"],
        **review_version(display),
        "title": display.get("title"),
        "body": display.get("body"),
        "species": display.get("speciesName"),
        "author": display.get("publicName"),
        "date": display.get("date"),
        "point": display.get("displayLocation"),
        "photo": bool(display.get("media")),
        "clip": {k: display["clip"][k] for k in ["kind", "duration", "bytes"]}
        if display.get("clip")
        else None,
        "clips": [{k: v[k] for k in ("kind", "duration", "bytes")} for v in display.get("clips", [])],
        "photoCount": len(display.get("gallery", [])) or int(bool(display.get("media"))),
    }


def report_rows(db, offset):
    targets = db.execute(
        "SELECT target id,max(created) created FROM reports GROUP BY target "
        "ORDER BY created DESC,id LIMIT ? OFFSET ?",
        (PAGE_SIZE, offset),
    )
    items = []
    for target in targets:
        record = target["id"]
        publication = db.execute(
            "SELECT id,created,display FROM publications WHERE id=?", (record,)
        ).fetchone()
        item = publication_row(publication) if publication else {}
        if record.startswith(("msg_", "gmsg_")):
            table = "messages" if record.startswith("msg_") else "group_messages"
            message = db.execute(f"SELECT body FROM {table} WHERE id=?", (record,)).fetchone()
            media = db.execute(
                "SELECT kind,position,metadata FROM message_attachments "
                "WHERE message=? AND state='active' ORDER BY position",
                (record,),
            ).fetchall()
            photos = sum(row["kind"] == "photo" for row in media)
            item.update(
                title="被举报的消息",
                body=message[0] if message else "原消息已删除",
                photo=bool(photos),
                photoCount=photos,
                clipScope="messages",
                clips=[
                    {**json.loads(row["metadata"]), "position": row["position"]}
                    for row in media
                    if row["kind"] != "photo"
                ],
            )
        reasons = db.execute("SELECT reason FROM reports WHERE target=? ORDER BY created DESC", (record,))
        items.append({**item, **dict(target), "reasons": [row[0] for row in reasons]})
    return items


@router.get("/queue", dependencies=[Depends(authenticated)])
def queue(
    database: DB, response: Response, tab: Tab = "post", page: Annotated[int, Query(ge=1, le=1000000)] = 1
):
    with database.transaction() as db:
        totals = counts(db)
        pages = max(1, (totals[tab] + PAGE_SIZE - 1) // PAGE_SIZE)
        page = min(page, pages)
        offset = (page - 1) * PAGE_SIZE
        if tab == "observation":
            items = grouped_observations(db, offset)
        elif tab in {"post", "map"}:
            rows = db.execute(
                "SELECT id,created,display FROM publications WHERE status='pending' AND channel=? "
                "ORDER BY created,id LIMIT ? OFFSET ?",
                (tab, PAGE_SIZE, offset),
            )
            items = [publication_row(row) for row in rows]
        elif tab == "reply":
            rows = db.execute(
                "SELECT r.id,r.created,r.body,r.species,json_extract(p.display,'$.title') title "
                "FROM replies r LEFT JOIN publications p ON p.id=r.post WHERE r.status='pending' "
                "ORDER BY r.created,r.id LIMIT ? OFFSET ?",
                (PAGE_SIZE, offset),
            )
            items = []
            for row in rows:
                item = dict(row)
                item["photoCount"] = db.execute(
                    "SELECT count(*) FROM reply_media WHERE reply=?", (row["id"],)
                ).fetchone()[0]
                item["clips"] = [
                    json.loads(value[0])
                    for value in db.execute(
                        "SELECT metadata FROM reply_clips WHERE reply=? ORDER BY position", (row["id"],)
                    )
                ]
                item["photo"] = bool(item["photoCount"])
                item["clipScope"] = "replies"
                items.append(item)
        elif tab == "reports":
            items = report_rows(db, offset)
        else:
            rows = db.execute(
                "SELECT target id,created,status,reviewer FROM decisions "
                "ORDER BY created DESC,id LIMIT ? OFFSET ?",
                (PAGE_SIZE, offset),
            )
            items = [dict(row) for row in rows]
    response.headers.update(HEADERS)
    return {"items": items, "counts": totals, "page": page, "pages": pages}


@router.get("/photos/{record}", dependencies=[Depends(authenticated)])
def photo(record: str, database: DB, index: int = 0):
    with database.transaction() as db:
        if record.startswith(("msg_", "gmsg_")):
            from bird_business.media_studio_store import media

            one(db, "SELECT 1 FROM reports WHERE target=?", record)
            position = one(
                db,
                "SELECT position FROM message_attachments WHERE message=? "
                "AND state='active' AND kind='photo' ORDER BY position LIMIT 1 OFFSET ?",
                record,
                index,
            )[0]
            _, value = media(db, "messages", record, position, staff=True)
            return Response(value, media_type=photo_type(value), headers=HEADERS)
        if record.startswith("reply_"):
            value = one(
                db,
                "SELECT p.jpeg FROM reply_media m JOIN replies r ON r.id=m.reply "
                "JOIN photos p ON p.id=m.media AND p.owner=r.owner "
                "WHERE r.id=? AND r.status='pending' AND m.position=?",
                record,
                index,
            )
            return Response(value[0], media_type=photo_type(value[0]), headers=HEADERS)
        one(
            db,
            "SELECT id FROM publications WHERE id=? AND (status='pending' OR EXISTS "
            "(SELECT 1 FROM reports WHERE target=publications.id))",
            record,
        )
        response = moderation_photo(db, record, index)
        response.headers.update(HEADERS)
        return response


@router.get("/clips/{record}", dependencies=[Depends(authenticated)])
def review_clip(record: str, request: Request, database: DB):
    from bird_business.post_clips import publication_clip, reply

    with database.transaction() as db:
        return reply(publication_clip(db, record, STAFF, True), None, request)


@router.get("/media-studio/{scope}/{record}/{position}", dependencies=[Depends(authenticated)])
def review_studio(
    scope: Literal["posts", "replies", "messages"], record: str, position: int, request: Request, database: DB
):
    from bird_business.media_studio_store import media
    from bird_business.post_clips import reply

    with database.transaction() as db:
        _, value = media(db, scope, record, position, staff=True)
        response = reply(value, None, request)
        response.headers.update(HEADERS)
        return response


@router.post("/actions/{kind}/{record}", dependencies=[Depends(authorized_write)])
def decide(
    kind: Literal["pending", "report"], record: str, body: ReviewDecision, database: DB, response: Response
):
    with database.transaction() as db:
        if kind == "report":
            result = decide_report(db, record, body.status, STAFF)
        else:
            result = decide_publication(
                db, record, body.status, STAFF, pending_only=True, version=body.reviewVersion
            )
            if body.status == "rejected" and body.reason.strip():
                db.execute(
                    "INSERT OR REPLACE INTO review_feedback VALUES(?,?)", (record, body.reason.strip())
                )
    response.headers.update(HEADERS)
    return result
