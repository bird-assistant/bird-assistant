"""Authenticated account-bound editable journal versions and resumable original transfers."""

import base64
import binascii
import hashlib
import math
from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from bird_business import journal_sync_store as s
from bird_business.community import DB, Member
from bird_business.community_store import encode, now, uid


def private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Vary"] = "Authorization, X-Sync-Owner"


def guard_owner(request: Request, owner: Member):
    expected = request.headers.get("X-Sync-Owner")
    if (request.method != "GET" or expected is not None) and expected != owner:
        raise s.error("SYNC_ACCOUNT_CHANGED", "账号已变化，请重新打开原稿同步页。", 409)
    return owner


Owner = Annotated[str, Depends(guard_owner)]
Identifier = Annotated[str, Path(pattern=r"^sync_[0-9a-f]{32}$")]
Document = Annotated[str, Path(pattern=r"^syncdoc_[0-9a-f]{32}$")]
router = APIRouter(
    prefix="/api/v1/community/journal-sync", tags=["editable-original-sync"], dependencies=[Depends(private)]
)


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Start(Input):
    reference: str = Field(min_length=1, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")
    document: str | None = Field(default=None, pattern=r"^syncdoc_[0-9a-f]{32}$")
    expectedRevision: int = Field(ge=0)
    bytes: int = Field(ge=16, le=s.MAX_ARCHIVE)
    checksum: int = Field(ge=0, le=0xFFFFFFFF)
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")


class Chunk(Input):
    data: str = Field(min_length=4, max_length=349528)
    checksum: int = Field(ge=0, le=0xFFFFFFFF)


class Remove(Input):
    expectedRevision: int = Field(ge=1)


@router.get("/capabilities")
def capabilities(owner: Owner):
    return {
        "version": 1,
        "editableOriginals": True,
        "chunkBytes": s.CHUNK,
        "maxBytes": s.MAX_ARCHIVE,
        "retainedVersions": 2,
        "maxDocuments": 12,
        "ownerBytes": s.OWNER_BYTES,
    }


@router.get("")
def listing(database: DB, owner: Owner, offset: Annotated[int, Query(ge=0, le=10000)] = 0):
    with database.transaction() as db:
        s.expire(db)
        rows = db.execute(
            "SELECT * FROM journal_sync_heads WHERE owner=? AND deleted=0 "
            "ORDER BY updated DESC,id LIMIT 21 OFFSET ?",
            (owner, offset),
        ).fetchall()
        return {"items": [s.document(db, r) for r in rows[:20]], "more": len(rows) > 20}


@router.get("/uploads")
def by_reference(reference: Annotated[str, Query(min_length=1, max_length=128)], database: DB, owner: Owner):
    with database.transaction() as db:
        s.expire(db)
        row = db.execute(
            "SELECT * FROM journal_sync_uploads WHERE owner=? AND reference=?", (owner, reference)
        ).fetchone()
        if row is None:
            raise s.missing()
        return s.summary(db, row)


@router.post("/uploads", status_code=201)
def start(body: Start, database: DB, owner: Owner):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        s.expire(db)
        if not db.execute("SELECT 1 FROM profiles WHERE member=?", (owner,)).fetchone():
            raise s.error("REGISTRATION_REQUIRED", "请先完成鸟友号资料。", 403)
        fingerprint = hashlib.sha256(encode(body.model_dump()).encode()).hexdigest()
        old = db.execute(
            "SELECT * FROM journal_sync_uploads WHERE owner=? AND reference=?", (owner, body.reference)
        ).fetchone()
        if old:
            if old["fingerprint"] != fingerprint:
                raise s.error("SYNC_CHANGED", "重试内容不同，请保留原任务并重新准备。")
            return s.summary(db, old)
        if body.document:
            current = s.head(db, body.document, owner)
            if current["revision"] != body.expectedRevision:
                raise s.error("SYNC_CONFLICT", "云端已有新版本；本机原稿未覆盖，请保留为独立副本。")
        elif body.expectedRevision != 0:
            raise s.error("SYNC_CHANGED", "新原稿不能带有旧版本号。", 422)
        count = db.execute(
            "SELECT count(*) FROM journal_sync_heads WHERE owner=? AND deleted=0", (owner,)
        ).fetchone()[0]
        staged, total = db.execute(
            "SELECT coalesce(sum(state='staging'),0),coalesce(sum(bytes),0) FROM journal_sync_uploads "
            "WHERE owner=? AND state IN ('staging','ready')",
            (owner,),
        ).fetchone()
        global_bytes = db.execute(
            "SELECT coalesce(sum(bytes),0) FROM journal_sync_uploads WHERE state IN ('staging','ready')"
        ).fetchone()[0]
        hourly = db.execute(
            "SELECT count(*) FROM journal_sync_uploads WHERE owner=? "
            "AND julianday(created)>julianday('now','-1 hour')",
            (owner,),
        ).fetchone()[0]
        if (
            (not body.document and count >= 12)
            or staged >= 2
            or hourly >= 30
            or total + body.bytes > s.OWNER_BYTES
            or global_bytes + body.bytes > s.GLOBAL_BYTES
        ):
            raise s.error("SYNC_QUOTA", "私有原稿空间或准备次数已满，请整理云端版本后重试。", 429)
        identifier, document = uid("sync"), body.document or uid("syncdoc")
        db.execute(
            "INSERT INTO journal_sync_uploads VALUES(?,?,?,?,?,?,0,'staging',?,?,?,?,?)",
            (
                identifier,
                owner,
                body.reference,
                fingerprint,
                document,
                body.expectedRevision,
                body.bytes,
                body.checksum,
                body.sha256,
                now(),
                "{}",
            ),
        )
        return s.summary(db, s.upload(db, identifier, owner))


@router.get("/uploads/{identifier}")
def status(identifier: Identifier, database: DB, owner: Owner):
    with database.transaction() as db:
        s.expire(db)
        return s.summary(db, s.upload(db, identifier, owner))


@router.put("/uploads/{identifier}/chunks/{position}")
def put_chunk(
    identifier: Identifier,
    position: Annotated[int, Path(ge=0, le=281)],
    body: Chunk,
    database: DB,
    owner: Owner,
):
    try:
        raw = base64.b64decode(body.data, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise s.error("SYNC_CHUNK", "片段编码不完整。", 422) from exc
    with database.transaction() as db:
        s.expire(db)
        row = s.upload(db, identifier, owner)
        expected = min(s.CHUNK, row["bytes"] - position * s.CHUNK)
        if expected <= 0 or len(raw) != expected or s.checksum(raw) != body.checksum:
            raise s.error("SYNC_CHUNK", "片段大小或校验不符。", 422)
        old = db.execute(
            "SELECT payload FROM journal_sync_chunks WHERE upload=? AND position=?", (identifier, position)
        ).fetchone()
        if row["state"] != "staging":
            raise s.error("SYNC_CHANGED", "上传已结束，请先核对任务回执。")
        if old:
            if bytes(old[0]) != raw:
                raise s.error("SYNC_CHANGED", "已确认的片段不能更换内容。")
        else:
            count = db.execute(
                "SELECT count(*) FROM journal_sync_chunks WHERE upload=?", (identifier,)
            ).fetchone()[0]
            if position != count:
                raise s.error("SYNC_CHUNK_ORDER", "请从上次确认的片段继续。")
            db.execute("INSERT INTO journal_sync_chunks VALUES(?,?,?)", (identifier, position, raw))
        return s.summary(db, row)


@router.post("/uploads/{identifier}/complete")
def complete(identifier: Identifier, database: DB, owner: Owner):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        s.expire(db)
        row = s.upload(db, identifier, owner)
        if row["state"] == "ready":
            s.head(db, row["document"], owner)
            return s.summary(db, row)
        if row["state"] != "staging":
            raise s.error("SYNC_CHANGED", "此上传已结束或过期，本机原稿仍保留。")
        count = db.execute(
            "SELECT count(*) FROM journal_sync_chunks WHERE upload=?", (identifier,)
        ).fetchone()[0]
        if count != math.ceil(row["bytes"] / s.CHUNK):
            raise s.error("SYNC_INCOMPLETE", "原稿尚未上传完整。")
        current = db.execute(
            "SELECT * FROM journal_sync_heads WHERE id=? AND owner=?", (row["document"], owner)
        ).fetchone()
        if (current and (current["deleted"] or current["revision"] != row["expected"])) or (
            not current and row["expected"] != 0
        ):
            raise s.error("SYNC_CONFLICT", "云端版本已变化或删除，请保留本机这份为独立副本。")
        if (
            not current
            and db.execute(
                "SELECT count(*) FROM journal_sync_heads WHERE owner=? AND deleted=0", (owner,)
            ).fetchone()[0]
            >= 12
        ):
            raise s.error("SYNC_QUOTA", "云端原稿已达数量上限。", 429)
        details = s.validate(db, row)
        revision = row["expected"] + 1
        db.execute(
            "UPDATE journal_sync_uploads SET state='ready',revision=?,metadata=? WHERE id=?",
            (revision, encode(details), identifier),
        )
        db.execute(
            "INSERT INTO journal_sync_heads VALUES(?,?,?,?,0,?) ON CONFLICT(id) DO UPDATE "
            "SET revision=excluded.revision,upload=excluded.upload,updated=excluded.updated",
            (row["document"], owner, revision, identifier, now()),
        )
        for old in db.execute(
            "SELECT id FROM journal_sync_uploads WHERE document=? AND state='ready' "
            "ORDER BY revision DESC LIMIT -1 OFFSET 2",
            (row["document"],),
        ).fetchall():
            s.clear(db, old[0], "retired")
        return s.summary(db, s.upload(db, identifier, owner))


@router.get("/uploads/{identifier}/chunks/{position}")
def get_chunk(
    identifier: Identifier, position: Annotated[int, Path(ge=0, le=281)], database: DB, owner: Owner
):
    with database.transaction() as db:
        row = s.upload(db, identifier, owner)
        s.head(db, row["document"], owner)
        if row["state"] != "ready":
            raise s.missing()
        part = db.execute(
            "SELECT payload FROM journal_sync_chunks WHERE upload=? AND position=?", (identifier, position)
        ).fetchone()
        if part is None:
            raise s.missing()
        raw = bytes(part[0])
        return {"data": base64.b64encode(raw).decode(), "checksum": s.checksum(raw), "position": position}


@router.delete("/uploads/{identifier}")
def abandon(identifier: Identifier, database: DB, owner: Owner):
    with database.transaction() as db:
        row = s.upload(db, identifier, owner)
        if row["state"] == "ready":
            raise s.error("SYNC_COMMITTED", "云端已保存，请先核对回执。")
        s.clear(db, identifier, "abandoned")
        return {"ended": True}


@router.get("/{document}/versions")
def versions(document: Document, database: DB, owner: Owner):
    with database.transaction() as db:
        s.head(db, document, owner)
        rows = db.execute(
            "SELECT * FROM journal_sync_uploads WHERE document=? AND owner=? AND state='ready' "
            "ORDER BY revision DESC",
            (document, owner),
        ).fetchall()
        return {"items": [s.summary(db, row) for row in rows]}


@router.get("/{document}")
def get_head(document: Document, database: DB, owner: Owner):
    with database.transaction() as db:
        return s.document(db, s.head(db, document, owner))


@router.delete("/{document}")
def remove(document: Document, body: Remove, database: DB, owner: Owner):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT * FROM journal_sync_heads WHERE id=? AND owner=?", (document, owner)
        ).fetchone()
        if not row:
            raise s.missing()
        if row["revision"] != body.expectedRevision:
            raise s.error("SYNC_CONFLICT", "云端版本已变化，请重新核对后删除。")
        for upload in db.execute(
            "SELECT id FROM journal_sync_uploads WHERE document=?", (document,)
        ).fetchall():
            s.clear(db, upload[0], "deleted")
        db.execute("UPDATE journal_sync_heads SET deleted=1,updated=? WHERE id=?", (now(), document))
        return {"removed": True}
