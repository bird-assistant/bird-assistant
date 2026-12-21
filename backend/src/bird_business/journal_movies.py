"""Owner-scoped asynchronous movie exports; temporary inputs are purpose-marked private books."""

from __future__ import annotations

import base64
import hashlib
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi import Path as ApiPath
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from bird_business import book_storage as books
from bird_business.books import private_response
from bird_business.community import DB, Member
from bird_business.community_store import now, uid
from bird_business.journal_movie_codec import (
    MAX_OUTPUT,
    MovieCancelled,
    MovieInvalid,
    extract_input,
    render_movie,
)
from bird_business.post_clips import binary, encoders_available
from bird_common.errors import ServiceError

LOGGER = logging.getLogger(__name__)

SCHEMA = """
CREATE TABLE IF NOT EXISTS journal_movie_jobs(
 id TEXT PRIMARY KEY,owner TEXT NOT NULL,reference TEXT NOT NULL,source TEXT NOT NULL,title TEXT NOT NULL,
 input_reference TEXT NOT NULL,input_book TEXT NOT NULL DEFAULT '',state TEXT NOT NULL,
 minimum INTEGER NOT NULL,progress INTEGER NOT NULL DEFAULT 0,error TEXT NOT NULL DEFAULT '',
 runner TEXT NOT NULL DEFAULT '',lease REAL NOT NULL DEFAULT 0,attempts INTEGER NOT NULL DEFAULT 0,
 created TEXT NOT NULL,updated TEXT NOT NULL,bytes INTEGER NOT NULL DEFAULT 0,
 checksum INTEGER NOT NULL DEFAULT 0,sha256 TEXT NOT NULL DEFAULT '',duration REAL NOT NULL DEFAULT 0,
 width INTEGER NOT NULL DEFAULT 0,height INTEGER NOT NULL DEFAULT 0,output BLOB,
 UNIQUE(owner,reference));
CREATE INDEX IF NOT EXISTS journal_movie_owner ON journal_movie_jobs(owner,created);
"""
COLUMNS = (
    "id,owner,reference,source,title,input_reference,input_book,state,minimum,progress,error,runner,lease,"
    "attempts,created,updated,bytes,checksum,sha256,duration,width,height"
)
ACTIVE = ("queued", "running")
ERRORS = {
    "INTERRUPTED": "服务中断，素材仍保留；可恢复制作。",
    "TIMEOUT": "制作超时，素材仍保留；可重试或减少片段。",
    "MOVIE_INTERVAL": "片段结束时间超过原文件时长。请缩短末尾后重试。",
    "MOVIE_RASTER": "页面图层尺寸或格式不匹配，请重新生成页面后制作。",
    "MOVIE_MEDIA": "视频或音频格式无法读取。请换用普通 MP4 视频或 MP3 录音。",
    "MOVIE_ENCODER": "服务未能处理音视频，请检查服务端编码器及素材兼容性。",
    "INPUT_INVALID": "素材或页面不符合视频限制，请调整原稿后重新制作。",
    "UNAVAILABLE": "制作暂未完成，原稿与素材仍保留。",
}
router = APIRouter(
    prefix="/api/v1/journal/movies", tags=["journal-movies"], dependencies=[Depends(private_response)]
)
MovieID = Annotated[str, ApiPath(pattern=r"^movie_[0-9a-f]{32}$")]


def fail(code, message, status=409):
    raise ServiceError(code, message, status)


def available(settings):
    if not settings.journal_movie_enabled:
        return False
    try:
        encoder, inspector = binary(settings, "ffmpeg"), binary(settings, "ffprobe")
        return bool(encoder and inspector and encoders_available(encoder, Path(encoder).stat().st_mtime_ns))
    except OSError:
        return False


def owned(db, ident, owner):
    row = db.execute(
        f"SELECT {COLUMNS} FROM journal_movie_jobs WHERE id=? AND owner=?", (ident, owner)
    ).fetchone()
    if row is None:
        fail("MOVIE_NOT_FOUND", "视频导出暂不可用或已过期。", 404)
    return row


def dispose_input(db, row):
    books_rows = db.execute(
        "SELECT b.id FROM journal_books b JOIN journal_movie_inputs i ON i.book=b.id "
        "WHERE b.owner=? AND b.reference=?",
        (row["owner"], row["input_reference"]),
    ).fetchall()
    for item in books_rows:
        db.execute("UPDATE journal_books SET state='withdrawn',metadata='{}' WHERE id=?", (item[0],))
        db.execute("DELETE FROM journal_book_chunks WHERE book=?", (item[0],))


def prune(db):
    for row in db.execute(
        f"SELECT {COLUMNS} FROM journal_movie_jobs WHERE julianday(created)<julianday('now','-24 hours')"
    ).fetchall():
        dispose_input(db, row)
        db.execute("DELETE FROM journal_movie_jobs WHERE id=?", (row["id"],))
    db.execute(
        "UPDATE journal_movie_jobs SET state='failed',error='INTERRUPTED',runner='',updated=? "
        "WHERE state IN ('queued','running') AND lease<?",
        (now(), time.time()),
    )
    books.prune(db)


def prune_store(database):
    with database.transaction() as db:
        prune(db)


def summary(db, row):
    prepared = db.execute(
        "SELECT b.id FROM journal_books b JOIN journal_movie_inputs i ON i.book=b.id "
        "WHERE b.owner=? AND b.reference=? AND b.state='ready'",
        (row["owner"], row["input_reference"]),
    ).fetchone()
    return {
        "version": 1,
        "id": row["id"],
        "source": row["source"],
        "title": row["title"],
        "inputReference": row["input_reference"],
        "inputBook": prepared[0] if prepared else "",
        "state": row["state"],
        "progress": row["progress"],
        "created": row["created"],
        "errorCode": row["error"],
        "message": ERRORS.get(row["error"], ""),
        "retryable": row["state"] == "failed"
        and row["error"] in {"INTERRUPTED", "TIMEOUT", "UNAVAILABLE"}
        and bool(prepared)
        and row["attempts"] < 3,
        "bytes": row["bytes"],
        "checksum": row["checksum"],
        "sha256": row["sha256"],
        "duration": row["duration"],
        "width": row["width"],
        "height": row["height"],
        "chunkBytes": books.CHUNK,
        "chunks": (row["bytes"] + books.CHUNK - 1) // books.CHUNK,
    }


class Create(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    reference: str = Field(min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")
    source: str = Field(min_length=1, max_length=200)
    title: str = Field(min_length=1, max_length=120)
    consent: StrictBool
    minPageSeconds: int = Field(default=5, ge=5, le=15)


class Attach(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    inputBook: str = Field(pattern=r"^book_[0-9a-f]{32}$")
    consent: StrictBool


class MovieEngine:
    def __init__(self, settings, store):
        self.settings, self.store = settings, store
        self.runner = uid("runner")
        self.stopping = threading.Event()
        self.pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix="journal-movie")
        self.store.db.executescript(SCHEMA)
        prune_store(self.store)
        self.sweeper = threading.Thread(target=self.sweep, name="journal-movie-expiry", daemon=True)
        self.sweeper.start()

    def sweep(self):
        while not self.stopping.wait(60):
            try:
                prune_store(self.store)
            except Exception:
                LOGGER.exception("journal movie expiry sweep failed")

    def close(self):
        self.stopping.set()
        self.sweeper.join(timeout=10)
        with self.store.transaction() as db:
            db.execute(
                "UPDATE journal_movie_jobs SET state='failed',error='INTERRUPTED',runner='',updated=? "
                "WHERE runner LIKE ? AND state IN ('queued','running')",
                (now(), self.runner + ":%"),
            )
        self.pool.shutdown(wait=True, cancel_futures=True)

    def enqueue(self, ident):
        with self.store.transaction() as db:
            row = db.execute("SELECT runner FROM journal_movie_jobs WHERE id=?", (ident,)).fetchone()
            attempt = row["runner"] if row else ""
        if not attempt:
            return
        try:
            self.pool.submit(self.run, ident, attempt)
        except RuntimeError:
            with self.store.transaction() as db:
                db.execute(
                    "UPDATE journal_movie_jobs SET state='failed',error='INTERRUPTED',runner='' WHERE "
                    "id=? AND runner=?",
                    (ident, attempt),
                )

    def run(self, ident, attempt=None):
        if attempt is None:
            with self.store.transaction() as db:
                initial = db.execute("SELECT runner FROM journal_movie_jobs WHERE id=?", (ident,)).fetchone()
                attempt = initial["runner"] if initial else ""
        deadline, heartbeat, previous = time.monotonic() + 180, 0.0, -1

        def guard():
            nonlocal heartbeat
            if self.stopping.is_set():
                raise MovieCancelled()
            if time.monotonic() > deadline:
                raise TimeoutError()
            with self.store.transaction() as db:
                row = db.execute(
                    "SELECT state,runner,input_book FROM journal_movie_jobs WHERE id=?", (ident,)
                ).fetchone()
                if not row or row["state"] not in ACTIVE or row["runner"] != attempt:
                    raise MovieCancelled()
                source = db.execute(
                    "SELECT state FROM journal_books WHERE id=?", (row["input_book"],)
                ).fetchone()
                if not source or source["state"] != "ready":
                    raise MovieInvalid("input unavailable")
                if time.monotonic() - heartbeat >= 5:
                    db.execute(
                        "UPDATE journal_movie_jobs SET lease=? WHERE id=? AND runner=?",
                        (time.time() + 20, ident, attempt),
                    )
                    heartbeat = time.monotonic()

        def progress(value):
            nonlocal previous
            value = max(5, min(99, 5 + int(value * 94)))
            if value == previous:
                return
            previous = value
            with self.store.transaction() as db:
                db.execute(
                    "UPDATE journal_movie_jobs SET progress=?,updated=? WHERE id=? AND runner=? AND "
                    "state='running'",
                    (value, now(), ident, attempt),
                )

        try:
            guard()
            with self.store.transaction() as db:
                row = db.execute(f"SELECT {COLUMNS} FROM journal_movie_jobs WHERE id=?", (ident,)).fetchone()
                db.execute(
                    "UPDATE journal_movie_jobs SET state='running',progress=1,updated=? WHERE id=? AND "
                    "runner=?",
                    (now(), ident, attempt),
                )
            with TemporaryDirectory(prefix="bird-journal-movie-") as temp:
                directory = Path(temp)
                document, sources = extract_input(self.store.path, row["input_book"], directory, guard)
                guard()
                output, plan = render_movie(
                    self.settings, document, sources, directory, guard, progress, row["minimum"]
                )
                guard()
                data = output.read_bytes()
                checksum, digest = books.checksum(data), hashlib.sha256(data).hexdigest()
                guard()
                with self.store.transaction() as db:
                    current = db.execute(
                        f"SELECT {COLUMNS} FROM journal_movie_jobs WHERE id=?", (ident,)
                    ).fetchone()
                    if not current or current["state"] != "running" or current["runner"] != attempt:
                        return
                    db.execute(
                        "UPDATE journal_movie_jobs SET state='ready',progress=100,error='',runner='',lease=0,"
                        "updated=?,bytes=?,checksum=?,sha256=?,duration=?,width=?,height=?,output=? "
                        "WHERE id=?",
                        (
                            now(),
                            len(data),
                            checksum,
                            digest,
                            plan["duration"],
                            plan["width"],
                            plan["height"],
                            data,
                            ident,
                        ),
                    )
                    dispose_input(db, current)
        except MovieCancelled:
            pass
        except Exception as exc:
            code = (
                "TIMEOUT"
                if isinstance(exc, TimeoutError)
                else "INPUT_INVALID"
                if isinstance(exc, (MovieInvalid, ServiceError, ValueError, KeyError, TypeError))
                else "UNAVAILABLE"
            )
            if isinstance(exc, MovieInvalid):
                code = {
                    "clip outside actual duration": "MOVIE_INTERVAL",
                    "page raster dimensions": "MOVIE_RASTER",
                    "page raster missing": "MOVIE_RASTER",
                    "one full-page top raster required": "MOVIE_RASTER",
                    "input format": "MOVIE_MEDIA",
                    "audio stream missing": "MOVIE_MEDIA",
                    "video stream missing": "MOVIE_MEDIA",
                    "encoder refused input": "MOVIE_ENCODER",
                    "output validation": "MOVIE_ENCODER",
                }.get(str(exc), code)
            with self.store.transaction() as db:
                db.execute(
                    "UPDATE journal_movie_jobs SET state='failed',error=?,runner='',lease=0,updated=? "
                    "WHERE id=? AND runner=? AND state IN ('queued','running')",
                    (code, now(), ident, attempt),
                )


@router.get("/capabilities")
def capabilities(request: Request, owner: Member):
    return {
        "version": 1,
        "enabled": available(request.app.state.settings),
        "owner": owner,
        "maxPages": 8,
        "maxSeconds": 120,
        "maxBytes": MAX_OUTPUT,
        "maxSide": 720,
        "fps": 24,
        "retentionHours": 24,
        "chunkBytes": books.CHUNK,
        "playbackFileVersion": 3,
    }


@router.get("")
def recent(database: DB, owner: Member):
    with database.transaction() as db:
        prune(db)
        rows = db.execute(
            f"SELECT {COLUMNS} FROM journal_movie_jobs WHERE owner=? ORDER BY created DESC,id DESC LIMIT 12",
            (owner,),
        ).fetchall()
        return {"items": [summary(db, row) for row in rows]}


@router.post("", status_code=201)
def create(body: Create, request: Request, database: DB, owner: Member):
    if not body.consent:
        fail("MOVIE_CONSENT", "请先确认本次视频制作与上传范围。", 422)
    if not available(request.app.state.settings):
        fail("MOVIE_UNAVAILABLE", "视频制作服务尚未启用，原稿仍保留。", 503)
    prune_store(database)
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        old = db.execute(
            f"SELECT {COLUMNS} FROM journal_movie_jobs WHERE owner=? AND reference=?", (owner, body.reference)
        ).fetchone()
        if old:
            if (old["source"], old["title"], old["minimum"]) != (
                body.source,
                body.title,
                body.minPageSeconds,
            ):
                fail("MOVIE_CHANGED", "这次视频内容已变化，请重新开始。")
            return summary(db, old)
        count = db.execute(
            "SELECT count(*) FROM journal_movie_jobs WHERE owner=? AND state NOT IN ('cancelled')", (owner,)
        ).fetchone()[0]
        pending = db.execute(
            "SELECT count(*) FROM journal_movie_jobs WHERE owner=? AND state IN "
            "('preparing','queued','running')",
            (owner,),
        ).fetchone()[0]
        hourly = db.execute(
            "SELECT count(*) FROM journal_movie_jobs WHERE owner=? AND "
            "julianday(created)>julianday('now','-1 hour')",
            (owner,),
        ).fetchone()[0]
        global_count = db.execute(
            "SELECT count(*) FROM journal_movie_jobs WHERE state!='cancelled'"
        ).fetchone()[0]
        size = db.execute(
            "SELECT coalesce(sum(bytes),0) FROM journal_movie_jobs WHERE owner=?", (owner,)
        ).fetchone()[0]
        global_size = db.execute("SELECT coalesce(sum(bytes),0) FROM journal_movie_jobs").fetchone()[0]
        if (
            count >= 4
            or pending
            or hourly >= 12
            or global_count >= 32
            or size + MAX_OUTPUT > 64 * 1024 * 1024
            or global_size + MAX_OUTPUT > 256 * 1024 * 1024
        ):
            fail("MOVIE_QUOTA", "请先恢复或取消未完成的视频，并整理不再需要的导出。", 429)
        ident = uid("movie")
        db.execute(
            "INSERT INTO "
            "journal_movie_jobs(id,owner,reference,source,title,input_reference,state,minimum,"
            "created,updated) "
            "VALUES(?,?,?,?,?,?,'preparing',?,?,?)",
            (
                ident,
                owner,
                body.reference,
                body.source,
                body.title,
                "movie-input-" + ident[6:],
                body.minPageSeconds,
                now(),
                now(),
            ),
        )
        return summary(db, owned(db, ident, owner))


@router.get("/{ident}")
def status(ident: MovieID, database: DB, owner: Member):
    prune_store(database)
    with database.transaction() as db:
        return summary(db, owned(db, ident, owner))


@router.put("/{ident}/input")
def attach(ident: MovieID, body: Attach, request: Request, database: DB, owner: Member):
    if not body.consent:
        fail("MOVIE_CONSENT", "请确认本次视频制作。", 422)
    if not available(request.app.state.settings):
        fail("MOVIE_UNAVAILABLE", "视频制作服务暂不可用，素材仍保留。", 503)
    engine = request.app.state.journal_movies
    prune_store(database)
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        row = owned(db, ident, owner)
        if row["state"] in (*ACTIVE, "ready"):
            if row["input_book"] != body.inputBook:
                fail("MOVIE_CHANGED", "制作中的素材不可替换。")
            return summary(db, row)
        if (
            row["state"] not in {"preparing", "failed"}
            or row["attempts"] >= 3
            or row["state"] == "failed"
            and row["error"] not in {"INTERRUPTED", "TIMEOUT", "UNAVAILABLE"}
        ):
            fail("MOVIE_RESTART", "请调整原稿后重新开始制作。")
        source = books.owned(db, body.inputBook, owner)
        if (
            source["state"] != "ready"
            or source["reference"] != row["input_reference"]
            or not books.movie_input(db, body.inputBook)
        ):
            fail("MOVIE_INPUT", "完整视频素材尚未就绪。")
        used = db.execute("SELECT coalesce(sum(bytes),0) FROM journal_movie_jobs").fetchone()[0]
        active_jobs = db.execute(
            "SELECT count(*) FROM journal_movie_jobs WHERE state IN ('queued','running')"
        ).fetchone()[0]
        owner_used = db.execute(
            "SELECT coalesce(sum(bytes),0) FROM journal_movie_jobs WHERE owner=?", (owner,)
        ).fetchone()[0]
        if (
            used + (active_jobs + 1) * MAX_OUTPUT > 256 * 1024 * 1024
            or owner_used + MAX_OUTPUT > 64 * 1024 * 1024
        ):
            fail("MOVIE_QUOTA", "成品空间暂满，请先整理不再需要的视频。", 429)
        if (
            db.execute(
                "SELECT count(*) FROM journal_movie_jobs WHERE state IN ('queued','running')"
            ).fetchone()[0]
            >= 2
        ):
            fail("MOVIE_BUSY", "制作服务正忙，完整素材已保留，可稍后恢复。", 429)
        db.execute(
            "UPDATE journal_movie_jobs SET "
            "state='queued',input_book=?,progress=0,error='',runner=?,lease=?,attempts=attempts+1,"
            "updated=? WHERE id=?",
            (body.inputBook, engine.runner + ":" + uid("attempt"), time.time() + 20, now(), ident),
        )
        result = summary(db, owned(db, ident, owner))
    engine.enqueue(ident)
    return result


@router.get("/{ident}/chunks/{position}")
def chunk(ident: MovieID, position: Annotated[int, ApiPath(ge=0, le=128)], database: DB, owner: Member):
    prune_store(database)
    with database.transaction() as db:
        row = owned(db, ident, owner)
        if row["state"] != "ready" or position * books.CHUNK >= row["bytes"]:
            fail("MOVIE_NOT_READY", "视频尚未制作完成。")
        part = bytes(
            db.execute(
                "SELECT substr(output,?,?) FROM journal_movie_jobs WHERE id=?",
                (position * books.CHUNK + 1, books.CHUNK, ident),
            ).fetchone()[0]
        )
        return {
            "id": ident,
            "position": position,
            "checksum": books.checksum(part),
            "data": base64.b64encode(part).decode("ascii"),
        }


@router.delete("/{ident}")
def cancel(ident: MovieID, database: DB, owner: Member):
    with database.transaction() as db:
        row = owned(db, ident, owner)
        db.execute(
            "UPDATE journal_movie_jobs SET "
            "state='cancelled',runner='',lease=0,bytes=0,checksum=0,sha256='',output=NULL,"
            "updated=? WHERE id=?",
            (now(), ident),
        )
        dispose_input(db, row)
        return {"cancelled": True}
