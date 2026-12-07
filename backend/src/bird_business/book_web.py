"""Browser whole-book reader and explicit mini-program authorization/review controls."""

from __future__ import annotations

import base64
import json
import re
from pathlib import Path as DiskPath
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Request, Response
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import Field, StrictBool

from bird_business import book_storage as b
from bird_business import book_web_access as a
from bird_business import book_web_model as model
from bird_business.books import BookID, Input, Position
from bird_business.community import DB, Member, log_decision, reviewer
from bird_business.community_store import now, uid

router = APIRouter(tags=["journal-web-reader"])
Staff = Annotated[str, Depends(reviewer)]
WEB = DiskPath(__file__).with_name("book_web")
MIME = {
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
    ".heic": "image/heic",
    ".heif": "image/heif",
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
}


class Pair(Input):
    code: str = Field(min_length=8, max_length=12, pattern=r"^[a-zA-Z2-9 -]+$")
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    consent: StrictBool


class PublicConsent(Input):
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    publicationRevision: str = Field(pattern=r"^bookreview_[a-f0-9]{32}$")
    consent: StrictBool


class Review(Input):
    revision: str = Field(pattern=r"^webreview_[a-f0-9]{32}$")
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    status: Literal["approved", "rejected"]
    reason: str = Field(default="", max_length=300)


class Report(Input):
    reason: str = Field(min_length=1, max_length=300)


def install_headers(app):
    @app.middleware("http")
    async def reader_headers(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/reading/"):
            response.headers.update(
                {
                    "Cache-Control": "private, no-store",
                    "Referrer-Policy": "no-referrer",
                    "X-Content-Type-Options": "nosniff",
                    "X-Frame-Options": "DENY",
                    "X-Robots-Tag": "noindex, nofollow, noarchive",
                    "Cross-Origin-Resource-Policy": "same-origin",
                    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
                    "Content-Security-Policy": (
                        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                        "img-src 'self' blob:; media-src 'self' blob:; connect-src 'self'; "
                        "font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
                    ),
                }
            )
        return response


@router.get("/reading/assets/{name:path}", include_in_schema=False)
def asset(name: str):
    allowed = {"reader.js", "reader.css", "render.js"}
    art = re.fullmatch(r"(decorations|papers|icons)/([a-z-]+)\.png", name)
    if name not in allowed and not art:
        raise b.missing()
    if art and (
        (art[1] == "decorations" and art[2] not in model.DECORATIONS)
        or (art[1] == "papers" and art[2] not in model.PAPERS)
        or (
            art[1] == "icons"
            and art[2]
            not in {
                "arrow",
                "search",
                "close",
                "folder",
                "more",
                "check",
                "play",
                "pause",
                "sun",
                "moon",
                "plus",
                "minus",
            }
        )
    ):
        raise b.missing()
    path = WEB / name
    if not path.is_file():
        raise b.missing()
    return FileResponse(path)


@router.get("/reading/{book}", include_in_schema=False)
def shell(book: BookID, request: Request):
    a.configured(request.app.state.settings)
    return FileResponse(WEB / "index.html", media_type="text/html")


@router.post("/reading/api/{book}/pair")
def pair(book: BookID, request: Request, response: Response, database: DB):
    with database.transaction() as db:
        return a.start_pair(db, request, response, book)


@router.get("/reading/api/{book}/status")
def status(book: BookID, request: Request, database: DB):
    a.configured(request.app.state.settings)
    with database.transaction() as db:
        current = a.live_session(db, request, book)
        if not current:
            return {"state": "closed", "expiresIn": 0}
        if current["state"] == "approved":
            a.authorized(db, request, book)
        return {
            "state": "ready" if current["state"] == "approved" else "pending",
            "expiresIn": max(0, int(current["expires"] - a.stamp())),
        }


@router.delete("/reading/api/{book}/session")
def end_session(book: BookID, request: Request, response: Response, database: DB):
    secret = a.check_csrf(request, book)
    with database.transaction() as db:
        db.execute(
            "UPDATE journal_web_sessions SET state='closed' WHERE secret_hash=? AND book=?",
            (a.digest(secret), book),
        )
    response.delete_cookie(a.cookie_name(book), path=a.cookie_path(book))
    return {"ended": True}


@router.get("/reading/api/{book}/manifest")
def manifest(book: BookID, request: Request, database: DB):
    with database.transaction() as db:
        row, reader = a.authorized(db, request, book)
        view = model.view(db, row)
        return {
            "version": 1,
            "id": book,
            "sha256": json.loads(row["metadata"])["sha256"],
            "author": a.member_card(db, row["owner"])["nickname"],
            "allowExport": bool(row["allow_export"]),
            "access": "paired" if reader else "public",
            "progressScope": a.digest(
                (reader or "public") + ":" + book + ":" + request.app.state.settings.mobile_signing_key
            )[:24],
            "csrf": a.csrf(a.request_secret(request, book), book) if reader else "",
            **view,
        }


@router.get("/reading/api/{book}/access")
def access(book: BookID, request: Request, database: DB):
    with database.transaction() as db:
        row, reader = a.authorized(db, request, book)
        return {
            "available": True,
            "sha256": json.loads(row["metadata"])["sha256"],
            "access": "paired" if reader else "public",
        }


def interval(value, size):
    if not value:
        return 0, size - 1, False
    match = re.fullmatch(r"bytes=(\d*)-(\d*)", value)
    if not match or not any(match.groups()):
        raise b.error("WEB_RANGE", "媒体片段范围无效。", 416)
    start, end = match.groups()
    if not start:
        length = int(end)
        if length <= 0:
            raise b.error("WEB_RANGE", "媒体片段范围无效。", 416)
        return max(0, size - length), size - 1, True
    first, last = int(start), min(int(end) if end else size - 1, size - 1)
    if first >= size or first > last:
        raise b.error("WEB_RANGE", "媒体片段范围无效。", 416)
    return first, last, True


def stream(database, request, book, start, count, export=False):
    cursor = start
    while count > 0:
        try:
            with database.transaction() as db:
                row, _ = a.authorized(db, request, book)
                if export and not row["allow_export"]:
                    return
                reader = b.Reader(db, book, row["bytes"])
                reader.position = cursor
                raw = reader.read(min(count, b.CHUNK))
        except b.ServiceError:
            return  # A revoked stream ends; already delivered bytes cannot be recalled.
        yield raw
        cursor += len(raw)
        count -= len(raw)


@router.get("/reading/api/{book}/media/{media}")
def media(
    book: BookID, media: Annotated[str, Path(pattern=r"^media-[0-9]{1,3}$")], request: Request, database: DB
):
    with database.transaction() as db:
        row, _ = a.authorized(db, request, book)
        _, entries = model.manifest(db, row)
        item = entries.get(media)
        if not item:
            raise b.missing()
        first, last, partial = interval(request.headers.get("range"), item["size"])
        headers = {
            "Accept-Ranges": "bytes",
            "Content-Length": str(last - first + 1),
            "Content-Disposition": 'inline; filename="' + media + item["extension"] + '"',
        }
        if partial:
            headers["Content-Range"] = f"bytes {first}-{last}/{item['size']}"
        return StreamingResponse(
            stream(database, request, book, item["offset"] + first, last - first + 1),
            status_code=206 if partial else 200,
            media_type=MIME[item["extension"]],
            headers=headers,
        )


@router.get("/reading/api/{book}/download")
def download(book: BookID, request: Request, database: DB):
    with database.transaction() as db:
        row, _ = a.authorized(db, request, book)
        if not row["allow_export"]:
            raise b.error("WEB_EXPORT_DISABLED", "作者未允许保存独立整本文件。", 403)
        return StreamingResponse(
            stream(database, request, book, 0, row["bytes"], True),
            media_type="application/octet-stream",
            headers={
                "Content-Length": str(row["bytes"]),
                "Content-Disposition": 'attachment; filename="bird-journal.birdjournal"',
            },
        )


@router.post("/reading/api/{book}/reports")
def report(book: BookID, body: Report, request: Request, database: DB):
    a.check_origin(request)
    with database.transaction() as db:
        a.limited(db, "report", a.ip_key(request), 5)
    with database.transaction() as db:
        row, _ = a.authorized(db, request, book)
        if a.web_publication(db, row)["status"] != "approved" or not body.reason.strip():
            raise b.missing()
        db.execute(
            "INSERT INTO journal_web_reports VALUES(?,?,?,?)",
            (uid("webreport"), book, body.reason.strip(), now()),
        )
    return {"received": True}


@router.get("/api/v1/community/books/{book}/web")
def web_state(book: BookID, request: Request, database: DB, reader: Member):
    origin = a.configured(request.app.state.settings)
    with database.transaction() as db:
        row = b.readable(db, book, reader)
        b.require_shareable(db, book)
        return a.owner_state(db, row, reader, origin)


@router.post("/api/v1/community/books/{book}/web-pair")
def approve_pair(book: BookID, body: Pair, request: Request, database: DB, reader: Member):
    a.configured(request.app.state.settings)
    with database.transaction() as db:
        a.limited(db, "approve", reader, 30)
    with database.transaction() as db:
        return a.approve_pair(db, book, body, reader)


@router.delete("/api/v1/community/books/{book}/web-sessions")
def end_own_sessions(book: BookID, request: Request, database: DB, reader: Member):
    a.configured(request.app.state.settings)
    with database.transaction() as db:
        # Ending one's own old sessions stays possible after the original grant was withdrawn.
        db.execute("UPDATE journal_web_sessions SET state='closed' WHERE book=? AND reader=?", (book, reader))
    return {"ended": True}


@router.post("/api/v1/community/books/{book}/web-publication")
def submit_public(book: BookID, body: PublicConsent, request: Request, database: DB, owner: Member):
    origin = a.configured(request.app.state.settings)
    with database.transaction() as db:
        row = b.owned(db, book, owner)
        if row["state"] != "ready":
            raise b.missing()
        b.require_shareable(db, book)
        a.submit_public(db, row, body, owner)
        return a.owner_state(db, row, owner, origin)


@router.delete("/api/v1/community/books/{book}/web-publication")
def withdraw_public(book: BookID, request: Request, database: DB, owner: Member):
    origin = a.configured(request.app.state.settings)
    with database.transaction() as db:
        row = b.owned(db, book, owner)
        db.execute(
            "UPDATE journal_web_publications SET status='withdrawn',reviewed=?,reason='' WHERE book=?",
            (now(), book),
        )
        return a.owner_state(db, row, owner, origin)


@router.get("/api/v1/community/books/web/moderation/queue")
def moderation_queue(database: DB, staff: Staff):
    with database.transaction() as db:
        rows = db.execute(
            "SELECT b.* FROM journal_web_publications w JOIN journal_books b ON b.id=w.book "
            "WHERE w.status='pending' AND b.state='ready' ORDER BY w.submitted,w.book LIMIT 100"
        ).fetchall()
        reports = db.execute(
            "SELECT r.*,b.owner FROM journal_web_reports r JOIN journal_books b ON b.id=r.book "
            "ORDER BY r.created DESC LIMIT 100"
        ).fetchall()
        return {
            "items": [
                {**b.summary(db, row, row["owner"]), "webPublication": a.web_publication(db, row)}
                for row in rows
                if a.web_publication(db, row)["status"] == "pending"
            ],
            "reports": [dict(row) for row in reports],
        }


@router.post("/api/v1/community/books/{book}/web-review")
def review(book: BookID, body: Review, database: DB, staff: Staff):
    with database.transaction() as db:
        row = db.execute("SELECT * FROM journal_books WHERE id=? AND state='ready'", (book,)).fetchone()
        if row is None:
            raise b.missing()
        current = a.web_publication(db, row)
        if (
            current["status"] not in {"pending", "approved"}
            or current["revision"] != body.revision
            or json.loads(row["metadata"])["sha256"] != body.sha256
            or body.status == "approved"
            and current["status"] != "pending"
        ):
            raise b.error("WEB_REVIEW_CHANGED", "网页公开版本或权限已变化，请重新核对。")
        db.execute(
            "UPDATE journal_web_publications SET status=?,reviewed=?,reason=? WHERE book=?",
            (body.status, now(), body.reason.strip(), book),
        )
        log_decision(db, book, "book_web_" + body.status, staff)
        return {"id": book, "webPublication": a.web_publication(db, row)}


def reviewable(db, book):
    row = db.execute("SELECT * FROM journal_books WHERE id=? AND state='ready'", (book,)).fetchone()
    if (
        row is None
        or not db.execute(
            "SELECT 1 FROM journal_web_publications WHERE book=? UNION ALL "
            "SELECT 1 FROM journal_web_reports WHERE book=? LIMIT 1",
            (book, book),
        ).fetchone()
    ):
        raise b.missing()
    return row


@router.get("/api/v1/community/books/{book}/web-review")
def review_metadata(book: BookID, database: DB, staff: Staff):
    with database.transaction() as db:
        row = reviewable(db, book)
        return {**b.summary(db, row, row["owner"]), "webPublication": a.web_publication(db, row)}


@router.get("/api/v1/community/books/{book}/web-review/chunks/{position}")
def review_chunk(book: BookID, position: Position, database: DB, staff: Staff):
    with database.transaction() as db:
        reviewable(db, book)
        row = db.execute(
            "SELECT payload FROM journal_book_chunks WHERE book=? AND position=?", (book, position)
        ).fetchone()
        if row is None:
            raise b.missing()
        raw = bytes(row[0])
        return {
            "position": position,
            "bytes": len(raw),
            "data": base64.b64encode(raw).decode(),
            "checksum": b.checksum(raw),
        }
