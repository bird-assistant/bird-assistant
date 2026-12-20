"""Private device archives. Separate from editable-publication sync and share grants."""

import base64
import binascii
import hashlib
import json
import math
import struct

from fastapi import APIRouter, Depends, Response
from pydantic import Field

from bird_business.book_storage import error, invalid_constant, strict_object
from bird_business.community import DB
from bird_business.community_store import missing, now, uid
from bird_business.journal_sync import Input, Owner, private
from bird_business.journal_sync_store import CHUNK, GLOBAL_BYTES, MAX_ARCHIVE, MAX_META

router = APIRouter(prefix="/api/v1/community/account-backup", dependencies=[Depends(private)])


def install(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS account_archives(
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, base TEXT NOT NULL, ready INTEGER NOT NULL,
        bytes INTEGER NOT NULL, digest TEXT NOT NULL, created TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS account_archive_owner ON account_archives(owner,ready,created);
    CREATE TABLE IF NOT EXISTS account_archive_parts(
        archive TEXT NOT NULL, position INTEGER NOT NULL, payload BLOB NOT NULL,
        PRIMARY KEY(archive,position));
    """)


class Begin(Input):
    base: str = Field(pattern=r"^(?:|arc_[a-f0-9]{32})$")
    bytes: int = Field(ge=16, le=MAX_ARCHIVE)
    sha256: str = Field(pattern=r"^[a-f0-9]{64}$")


class Part(Input):
    data: str = Field(min_length=4, max_length=349528)


def remove(db, key):
    db.execute("DELETE FROM account_archive_parts WHERE archive=?", (key,))
    db.execute("DELETE FROM account_archives WHERE id=?", (key,))


def versions(db, owner):
    return db.execute(
        "SELECT * FROM account_archives WHERE owner=? AND ready=1 ORDER BY rowid DESC", (owner,)
    ).fetchall()


def current(db, owner, base):
    heads = versions(db, owner)
    if base != (heads[0]["id"] if heads else ""):
        raise error("BACKUP_CHANGED", "云端版本已变动，请先检查最新副本。")
    return heads


def owned(db, owner, key):
    row = db.execute("SELECT * FROM account_archives WHERE owner=? AND id=?", (owner, key)).fetchone()
    if not row:
        raise missing()
    return row


def describe(row):
    return {"id": row["id"], "bytes": row["bytes"], "sha256": row["digest"], "created": row["created"]}


@router.get("")
def listing(database: DB, owner: Owner):
    with database.transaction() as db:
        return {"version": 1, "owner": owner, "items": [describe(row) for row in versions(db, owner)]}


@router.post("")
def begin(body: Begin, database: DB, owner: Owner):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        for row in db.execute(
            "SELECT id FROM account_archives WHERE ready=0 AND julianday(created)<julianday('now','-1 day')"
        ).fetchall():
            remove(db, row["id"])
        current(db, owner, body.base)
        for row in db.execute(
            "SELECT * FROM account_archives WHERE owner=? AND ready=0", (owner,)
        ).fetchall():
            if row["digest"] == body.sha256 and row["bytes"] == body.bytes and row["base"] == body.base:
                return {"id": row["id"]}
            remove(db, row["id"])
        total = db.execute("SELECT coalesce(sum(bytes),0) FROM account_archives").fetchone()[0]
        if total + body.bytes > GLOBAL_BYTES:
            raise error("BACKUP_FULL", "云端备份空间不足，已保留当前副本。", 429)
        key = uid("arc")
        db.execute(
            "INSERT INTO account_archives VALUES(?,?,?,0,?,?,?)",
            (key, owner, body.base, body.bytes, body.sha256, now()),
        )
        return {"id": key}


@router.put("/{key}/part/{index}")
def write(key: str, index: int, body: Part, database: DB, owner: Owner):
    try:
        raw = base64.b64decode(body.data, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise error("BACKUP_INVALID", "分片格式有误。", 422) from exc
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        row = owned(db, owner, key)
        if row["ready"] or not 0 <= index < math.ceil(row["bytes"] / CHUNK):
            raise error("BACKUP_STATE", "分片位置或版本不匹配。")
        if len(raw) != min(CHUNK, row["bytes"] - index * CHUNK):
            raise error("BACKUP_INVALID", "分片大小不符。", 422)
        old = db.execute(
            "SELECT payload FROM account_archive_parts WHERE archive=? AND position=?", (key, index)
        ).fetchone()
        if old and old[0] != raw:
            raise error("BACKUP_STATE", "已保存的分片内容不一致。")
        if not old:
            db.execute("INSERT INTO account_archive_parts VALUES(?,?,?)", (key, index, raw))
        return {"position": index}


def validate(db, row):
    # Stream the digest, keeping only a bounded directory. Full model validation also runs before restore.
    digest, prefix, count = hashlib.sha256(), bytearray(), 0
    for part in db.execute(
        "SELECT payload FROM account_archive_parts WHERE archive=? ORDER BY position", (row["id"],)
    ):
        raw = part[0]
        digest.update(raw)
        count += len(raw)
        if len(prefix) < MAX_META + 12:
            prefix.extend(raw[: MAX_META + 12 - len(prefix)])
    if count != row["bytes"] or digest.hexdigest() != row["digest"] or prefix[:8] != b"BIRDBK01":
        raise error("BACKUP_CHECK", "备份不完整，旧副本未变。", 422)
    try:
        length = struct.unpack_from("<I", prefix, 8)[0]
        if not 0 < length <= MAX_META:
            raise ValueError
        obj = json.loads(
            prefix[12 : length + 12].decode(),
            object_pairs_hook=strict_object,
            parse_constant=invalid_constant,
        )
        if obj["kind"] != "bird-assistant-local-backup" or obj["version"] not in range(1, 8):
            raise ValueError
        if not any(obj.get(k) for k in ("journals", "notes", "places", "observations", "posts", "folders")):
            raise ValueError
        sizes = [m["size"] for m in obj["media"]]
        if (
            any(type(n) is not int or n <= 0 for n in sizes)
            or length + 16 + sum(sizes) + 4 * len(sizes) != count
        ):
            raise ValueError
    except (ValueError, KeyError, TypeError, RecursionError) as exc:
        raise error("BACKUP_DIRECTORY", "目录不完整或内容为空，未替换云端副本。", 422) from exc


@router.post("/{key}/complete")
def finish(key: str, database: DB, owner: Owner):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        row = owned(db, owner, key)
        if row["ready"]:
            return describe(row)
        heads = current(db, owner, row["base"])
        validate(db, row)
        db.execute("UPDATE account_archives SET ready=1,created=? WHERE id=?", (now(), key))
        for old in heads[1:]:
            remove(db, old["id"])
        return describe(owned(db, owner, key))


@router.get("/{key}/part/{index}")
def download(key: str, index: int, database: DB, owner: Owner):
    with database.transaction() as db:
        if not owned(db, owner, key)["ready"] or not 0 <= index < math.ceil(MAX_ARCHIVE / CHUNK):
            raise missing()
        part = db.execute(
            "SELECT payload FROM account_archive_parts WHERE archive=? AND position=?", (key, index)
        ).fetchone()
        if not part:
            raise missing()
        return {"position": index, "data": base64.b64encode(part[0]).decode()}


@router.delete("/{key}")
def delete(key: str, database: DB, owner: Owner, response: Response):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        owned(db, owner, key)
        remove(db, key)
        response.status_code = 204
