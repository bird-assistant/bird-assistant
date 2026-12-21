"""Authenticated private whole-book upload, reading, collection and withdrawal."""

import base64
import binascii
import hashlib
import math
import sqlite3
import struct
from contextlib import closing
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from bird_business import book_storage as b
from bird_business.community import DB, Member
from bird_business.community_store import encode, now, uid


def private_response(response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Vary"] = "Authorization"


router = APIRouter(
    prefix="/api/v1/community/books", tags=["private-journal-books"], dependencies=[Depends(private_response)]
)
BookID = Annotated[str, Path(pattern=r"^book_[0-9a-f]{32}$")]
Position = Annotated[int, Path(ge=0, le=132)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Start(Input):
    reference: str = Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9_-]+$")
    bytes: int = Field(ge=16, le=b.MAX_ARCHIVE)
    checksum: int = Field(ge=0, le=0xFFFFFFFF)
    allowExport: StrictBool = False
    movieInput: StrictBool = False


class Chunk(Input):
    data: str = Field(min_length=4, max_length=349528)
    checksum: int = Field(ge=0, le=0xFFFFFFFF)


@router.get("/capabilities")
def capabilities(owner: Member, request: Request):
    return {
        "version": 1,
        "privateBooks": True,
        "playbackFileVersion": 3,
        "movieInputs": True,
        "messageGrants": True,
        "collection": True,
        "chunkBytes": b.CHUNK,
        "maxBytes": b.MAX_ARCHIVE,
        "ownerBytes": b.OWNER_BYTES,
        "publicPublishing": True,
        "publicReview": 1,
        "discussionPosts": True,
        "journalWebVersion": 1,
        "journalWebConfigured": bool(request.app.state.settings.journal_web_origin),
    }


@router.get("/owned")
def owned(database: DB, owner: Member, offset: Annotated[int, Query(ge=0, le=10000)] = 0):
    with database.transaction() as db:
        b.prune(db)
        rows = db.execute(
            "SELECT * FROM journal_books WHERE owner=? AND state!='withdrawn' AND NOT EXISTS "
            "(SELECT 1 FROM journal_movie_inputs i WHERE i.book=journal_books.id) ORDER BY "
            "created "
            "DESC,id DESC LIMIT 21 OFFSET ?",
            (owner, offset),
        ).fetchall()
        return {"items": [b.summary(db, row, owner) for row in rows[:20]], "more": len(rows) > 20}


@router.get("/collected")
def collected(database: DB, owner: Member, offset: Annotated[int, Query(ge=0, le=10000)] = 0):
    with database.transaction() as db:
        rows = db.execute(
            "SELECT book,created FROM journal_book_collection WHERE owner=? ORDER BY created "
            "DESC,book DESC LIMIT 21 OFFSET ?",
            (owner, offset),
        ).fetchall()
        items = []
        for row in rows[:20]:
            try:
                item = b.summary(db, b.readable(db, row["book"], owner), owner)
            except b.ServiceError:
                item = {
                    "id": row["book"],
                    "available": False,
                    "title": "共享手帐已不可访问",
                    "collected": True,
                }
            items.append({**item, "collectedAt": row["created"]})
        return {"items": items, "more": len(rows) > 20}


@router.post("", status_code=201)
def start(body: Start, database: DB, owner: Member):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        if not db.execute("SELECT 1 FROM profiles WHERE member=?", (owner,)).fetchone():
            raise b.error("REGISTRATION_REQUIRED", "请先完成社区账号资料。", 403)
        b.prune(db)
        if body.movieInput and (body.allowExport or not body.reference.startswith("movie-input-")):
            raise b.error("MOVIE_INPUT_INVALID", "导出素材必须为独立的私有临时输入。", 422)
        if (
            body.movieInput
            and not db.execute(
                "SELECT 1 FROM journal_movie_jobs WHERE owner=? AND input_reference=? AND state='preparing'",
                (owner, body.reference),
            ).fetchone()
        ):
            raise b.error("MOVIE_INPUT_EXPIRED", "视频准备已结束，请重新开始。", 409)
        content = body.model_dump() if body.movieInput else body.model_dump(exclude={"movieInput"})
        fingerprint = hashlib.sha256(encode(content).encode()).hexdigest()
        old = db.execute(
            "SELECT * FROM journal_books WHERE owner=? AND reference=?", (owner, body.reference)
        ).fetchone()
        if old:
            if old["fingerprint"] != fingerprint or old["state"] == "withdrawn":
                raise b.error("BOOK_CHANGED", "这次共享已结束或内容不同，请重新准备。")
            return b.summary(db, old, owner)
        count, staged, total = db.execute(
            "SELECT count(*),sum(state IN ('staging','checking')),coalesce(sum(bytes),0) FROM journal_books "
            "WHERE owner=? AND state!='withdrawn'",
            (owner,),
        ).fetchone()
        global_bytes = db.execute(
            "SELECT coalesce(sum(bytes),0) FROM journal_books WHERE state!='withdrawn'"
        ).fetchone()[0]
        hourly = db.execute(
            "SELECT count(*) FROM journal_books WHERE owner=? AND "
            "julianday(created)>julianday('now','-1 hour')",
            (owner,),
        ).fetchone()[0]
        if (
            count >= 8
            or hourly >= 12
            or (staged or 0) >= 2
            or total + body.bytes > b.OWNER_BYTES
            or global_bytes + body.bytes > b.GLOBAL_BYTES
        ):
            raise b.error("BOOK_QUOTA", "共享空间已满，请先停止不再需要的共享。", 429)
        book = uid("book")
        db.execute(
            "INSERT INTO journal_books VALUES(?,?,?,?,'staging',?,?,?,?,?)",
            (
                book,
                owner,
                body.reference,
                fingerprint,
                body.bytes,
                body.checksum,
                int(body.allowExport),
                now(),
                encode({"title": "正在准备的手帐", "pages": 0, "clips": 0}),
            ),
        )
        if body.movieInput:
            db.execute("INSERT INTO journal_movie_inputs VALUES(?,?,?)", (book, owner, now()))
        return b.summary(db, b.owned(db, book, owner), owner)


@router.put("/{book}/chunks/{position}")
def put_chunk(book: BookID, position: Position, body: Chunk, database: DB, owner: Member):
    try:
        payload = base64.b64decode(body.data, validate=True)
    except (ValueError, binascii.Error):
        raise b.error("BOOK_CHUNK", "片段传输格式无效，请重试。", 422) from None
    if b.checksum(payload) != body.checksum:
        raise b.error("BOOK_CHUNK", "片段校验失败，请重试。", 422)
    with database.transaction() as db:
        row = b.owned(db, book, owner)
        if row["state"] != "staging":
            raise b.error("BOOK_CHANGED", "这份共享已结束上传。")
        expected = min(b.CHUNK, row["bytes"] - position * b.CHUNK)
        if expected <= 0 or len(payload) != expected:
            raise b.error("BOOK_CHUNK", "片段长度与整本目录不符。", 422)
        old = db.execute(
            "SELECT payload FROM journal_book_chunks WHERE book=? AND position=?", (book, position)
        ).fetchone()
        if old:
            if bytes(old[0]) != payload:
                raise b.error("BOOK_CHANGED", "重试片段与原内容不同。")
        else:
            next_chunk = db.execute(
                "SELECT count(*) FROM journal_book_chunks WHERE book=?", (book,)
            ).fetchone()[0]
            if position != next_chunk:
                raise b.error("BOOK_CHUNK_ORDER", "请按顺序继续上传。")
            db.execute("INSERT INTO journal_book_chunks VALUES(?,?,?)", (book, position, payload))
        return {"position": position, "bytes": len(payload), "checksum": body.checksum}


@router.post("/{book}/complete")
def complete(book: BookID, database: DB, owner: Member):
    with database.transaction() as db:
        row = b.owned(db, book, owner)
        if row["state"] == "ready":
            return b.summary(db, row, owner)
        if row["state"] == "withdrawn":
            raise b.missing()
    if not b.VALIDATION_SLOTS.acquire(blocking=False):
        raise b.error("BOOK_BUSY", "整本校验正忙，请稍后重试。", 503)
    try:
        with database.transaction() as db:
            row = b.owned(db, book, owner)
            if row["state"] == "ready":
                return b.summary(db, row, owner)
            if row["state"] == "withdrawn":
                raise b.missing()
            if row["state"] == "checking":
                raise b.error("BOOK_IN_PROGRESS", "当前版本正在校验，请稍后刷新。")
            count = db.execute("SELECT count(*) FROM journal_book_chunks WHERE book=?", (book,)).fetchone()[0]
            if count != math.ceil(row["bytes"] / b.CHUNK):
                raise b.error("BOOK_INCOMPLETE", "整本文件尚未上传完整。")
            db.execute("UPDATE journal_books SET state='checking' WHERE id=?", (book,))
        # A read-only SQLite snapshot permits unrelated community writes and withdrawal.
        # Chunks cannot change once checking starts. Recheck state before making it readable.
        try:
            with closing(sqlite3.connect(str(database.path), timeout=10)) as checker:
                checker.row_factory = sqlite3.Row
                checker.execute("PRAGMA query_only=ON")
                checker.execute("BEGIN")
                checker.execute("SELECT 1 FROM journal_book_chunks WHERE book=? LIMIT 1", (book,)).fetchone()
                details = b.validate(checker, row)
        except Exception:
            with database.transaction() as db:
                db.execute(
                    "UPDATE journal_books SET state='staging' WHERE id=? AND state='checking'", (book,)
                )
            raise
        with database.transaction() as db:
            row = b.owned(db, book, owner)
            if row["state"] != "checking":
                raise b.missing()
            db.execute(
                "UPDATE journal_books SET state='ready',metadata=? WHERE id=?", (encode(details), book)
            )
            return b.summary(db, b.readable(db, book, owner), owner)
    finally:
        b.VALIDATION_SLOTS.release()


@router.get("/{book}")
def metadata(book: BookID, database: DB, owner: Member):
    with database.transaction() as db:
        return {**b.summary(db, b.readable(db, book, owner), owner), "binaryWindow": 4}


@router.get("/{book}/windows/{position}")
def get_window(book: BookID, position: Position, database: DB, owner: Member):
    """At most 1 MiB of immutable content. Check the live grant for each request."""
    with database.transaction() as db:
        row = b.readable(db, book, owner)
        remaining = math.ceil(row["bytes"] / b.CHUNK) - position
        chunks = db.execute(
            "SELECT position,payload FROM journal_book_chunks WHERE book=? AND position>=? "
            "ORDER BY position LIMIT 4",
            (book, position),
        ).fetchall()
        if remaining <= 0 or len(chunks) != min(4, remaining):
            raise b.missing()
    # Hash outside the community transaction. Preserve individual chunk checks
    # and indices even though a single HTTP response carries up to four chunks.
    data = bytearray()
    for index, payload in chunks:
        data.extend(struct.pack("<III", index, len(payload), b.checksum(payload)))
        data.extend(payload)
    return Response(
        content=bytes(data),
        media_type="application/octet-stream",
        headers={"Cache-Control": "private, no-store", "Vary": "Authorization"},
    )


@router.get("/{book}/chunks/{position}")
def get_chunk(book: BookID, position: Position, database: DB, owner: Member):
    with database.transaction() as db:
        b.readable(db, book, owner)
        row = db.execute(
            "SELECT payload FROM journal_book_chunks WHERE book=? AND position=?", (book, position)
        ).fetchone()
        if row is None:
            raise b.missing()
        payload = bytes(row[0])
        return {
            "position": position,
            "bytes": len(payload),
            "checksum": b.checksum(payload),
            "data": base64.b64encode(payload).decode(),
        }


@router.put("/{book}/collection")
def collect(book: BookID, database: DB, owner: Member):
    with database.transaction() as db:
        b.readable(db, book, owner)
        b.require_shareable(db, book)
        if (
            db.execute("SELECT count(*) FROM journal_book_collection WHERE owner=?", (owner,)).fetchone()[0]
            >= 200
            and not db.execute(
                "SELECT 1 FROM journal_book_collection WHERE owner=? AND book=?", (owner, book)
            ).fetchone()
        ):
            raise b.error("BOOK_COLLECTION_FULL", "整本收录已满，请先移出不再需要的引用。", 429)
        db.execute("INSERT OR IGNORE INTO journal_book_collection VALUES(?,?,?)", (owner, book, now()))
        return {"collected": True}


@router.delete("/{book}/collection")
def uncollect(book: BookID, database: DB, owner: Member):
    with database.transaction() as db:
        db.execute("DELETE FROM journal_book_collection WHERE owner=? AND book=?", (owner, book))
        return {"collected": False}


@router.delete("/{book}")
def withdraw(book: BookID, database: DB, owner: Member):
    with database.transaction() as db:
        b.owned(db, book, owner)
        db.execute("UPDATE journal_books SET state='withdrawn',metadata='{}' WHERE id=?", (book,))
        db.execute("DELETE FROM journal_book_chunks WHERE book=?", (book,))
        return {"withdrawn": True}
