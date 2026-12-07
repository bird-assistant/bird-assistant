"""Private, mutable editable originals. Never shares the public-book grant tables."""

import hashlib
import json
import math
import re
import struct

from bird_business.book_storage import checksum, error, invalid_constant, strict_object
from bird_business.community_store import missing

CHUNK = 256 * 1024
MAX_META = 6 * 1024 * 1024
MAX_MEDIA = 64 * 1024 * 1024
MAX_ARCHIVE = MAX_META + MAX_MEDIA + 65536
OWNER_BYTES = 256 * 1024 * 1024
GLOBAL_BYTES = 1024 * 1024 * 1024
SCHEMA = """
CREATE TABLE IF NOT EXISTS journal_sync_heads(
 id TEXT PRIMARY KEY,owner TEXT NOT NULL,revision INTEGER NOT NULL,upload TEXT NOT NULL,
 deleted INTEGER NOT NULL DEFAULT 0,updated TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS journal_sync_owners ON journal_sync_heads(owner,deleted,updated);
CREATE TABLE IF NOT EXISTS journal_sync_uploads(
 id TEXT PRIMARY KEY,owner TEXT NOT NULL,reference TEXT NOT NULL,fingerprint TEXT NOT NULL,
 document TEXT NOT NULL,expected INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0,
 state TEXT NOT NULL,bytes INTEGER NOT NULL,checksum INTEGER NOT NULL,sha256 TEXT NOT NULL,
 created TEXT NOT NULL,metadata TEXT NOT NULL,UNIQUE(owner,reference));
CREATE INDEX IF NOT EXISTS journal_sync_versions ON journal_sync_uploads(document,state,revision);
CREATE TABLE IF NOT EXISTS journal_sync_chunks(
 upload TEXT NOT NULL,position INTEGER NOT NULL,payload BLOB NOT NULL,PRIMARY KEY(upload,position));
"""


def install(db):
    db.executescript(SCHEMA)


def head(db, document, owner):
    row = db.execute("SELECT * FROM journal_sync_heads WHERE id=? AND owner=?", (document, owner)).fetchone()
    if row is None or row["deleted"]:
        raise missing()
    return row


def upload(db, identifier, owner):
    row = db.execute(
        "SELECT * FROM journal_sync_uploads WHERE id=? AND owner=?", (identifier, owner)
    ).fetchone()
    if row is None:
        raise missing()
    return row


def clear(db, identifier, state):
    db.execute("DELETE FROM journal_sync_chunks WHERE upload=?", (identifier,))
    db.execute("UPDATE journal_sync_uploads SET state=?,metadata='{}' WHERE id=?", (state, identifier))


def expire(db):
    rows = db.execute(
        "SELECT id FROM journal_sync_uploads WHERE state='staging' "
        "AND julianday(created)<julianday('now','-24 hours')"
    ).fetchall()
    for row in rows:
        clear(db, row[0], "expired")


def summary(db, row):
    return {
        **json.loads(row["metadata"]),
        "id": row["id"],
        "document": row["document"],
        "state": row["state"],
        "reference": row["reference"],
        "revision": row["revision"],
        "expectedRevision": row["expected"],
        "bytes": row["bytes"],
        "checksum": row["checksum"],
        "sha256": row["sha256"],
        "created": row["created"],
        "chunkBytes": CHUNK,
        "chunks": math.ceil(row["bytes"] / CHUNK),
        "nextChunk": db.execute(
            "SELECT count(*) FROM journal_sync_chunks WHERE upload=?", (row["id"],)
        ).fetchone()[0],
    }


def document(db, row):
    return {**summary(db, upload(db, row["upload"], row["owner"])), "updated": row["updated"]}


class Reader:
    def __init__(self, db, identifier, total):
        self.db, self.identifier, self.total = db, identifier, total
        self.position, self.index, self.cached = 0, -1, b""

    def read(self, size):
        if size < 0 or size > MAX_META or self.position + size > self.total:
            raise ValueError("frame size")
        result = bytearray()
        while size:
            index, offset = divmod(self.position, CHUNK)
            if index != self.index:
                row = self.db.execute(
                    "SELECT payload FROM journal_sync_chunks WHERE upload=? AND position=?",
                    (self.identifier, index),
                ).fetchone()
                if row is None:
                    raise ValueError("missing chunk")
                self.index, self.cached = index, bytes(row[0])
            count = min(size, len(self.cached) - offset)
            if count <= 0:
                raise ValueError("short chunk")
            result.extend(self.cached[offset : offset + count])
            self.position += count
            size -= count
        return bytes(result)

    def u32(self):
        return struct.unpack("<I", self.read(4))[0]


def validate(db, row):
    """Bound transport, scope and original references; native restore validates the complete editor model."""
    r = Reader(db, row["id"], row["bytes"])
    try:
        if r.read(8) != b"BIRDBK01":
            raise ValueError("magic")
        length = r.u32()
        if not 1 <= length <= MAX_META:
            raise ValueError("metadata size")
        raw = r.read(length)
        if checksum(raw) != r.u32():
            raise ValueError("metadata checksum")
        m = json.loads(raw, object_pairs_hook=strict_object, parse_constant=invalid_constant)
        if (
            set(m) - {"kind", "version", "created", "places", "journals", "media", "notes", "folders"}
            or m.get("kind") != "bird-assistant-local-backup"
            or type(m.get("version")) is not int
            or m["version"] not in (1, 2, 3, 4, 5)
            or not isinstance(m.get("created"), str)
            or m.get("places") != []
            or m.get("notes", []) != []
            or m.get("folders", []) != []
            or not isinstance(m.get("journals"), list)
            or len(m["journals"]) != 1
            or not isinstance(m.get("media"), list)
            or len(m["media"]) > 4096
        ):
            raise ValueError("one-journal scope")
        entries, total = {}, 0
        for entry in m["media"]:
            ident, size = entry["id"], entry["size"]
            extension = entry.get("extension", ".jpg")
            if (
                set(entry) - {"id", "size", "extension"}
                or not isinstance(ident, str)
                or not re.fullmatch(r"media-[0-9]{1,4}", ident)
                or ident in entries
                or type(size) is not int
                or not 0 < size <= MAX_MEDIA
                or not isinstance(extension, str)
                or not re.fullmatch(
                    r"\.(jpg|png|webp|gif|bmp|heic|heif|mp4|mov|mp3|m4a|aac|wav|ogg)", extension
                )
            ):
                raise ValueError("media entry")
            entries[ident] = {"size": size, "extension": extension}
            total += size
        if total > MAX_MEDIA or 16 + length + total + len(entries) * 4 != row["bytes"]:
            raise ValueError("archive size")
        original = m["journals"][0]
        if not isinstance(original, dict) or not isinstance(original.get("id"), str):
            raise ValueError("journal id")
        seen = set()

        def source(src):
            if not isinstance(src, str):
                raise ValueError("media source")
            if re.fullmatch(r"/assets/[A-Za-z0-9_./-]+", src) and not any(
                p in (".", "..") for p in src.split("/")
            ):
                return
            if not src.startswith("bird-backup:") or src[12:] not in entries:
                raise ValueError("external original")
            seen.add(src[12:])

        def check_doc(doc):
            if (
                not isinstance(doc, dict)
                or doc.get("id") != original["id"]
                or type(doc.get("version")) is not int
                or doc["version"] not in (1, 2)
                or not isinstance(doc.get("title"), str)
                or len(doc["title"]) > 1000
            ):
                raise ValueError("journal model")
            pages = doc.get("pages") if doc["version"] == 2 else [doc]
            if not isinstance(pages, list) or not 1 <= len(pages) <= 32:
                raise ValueError("pages")
            for page in [doc, *pages]:
                if (
                    not isinstance(page, dict)
                    or not isinstance(page.get("elements"), list)
                    or len(page["elements"]) > 4096
                ):
                    raise ValueError("page elements")
                if page.get("backgroundImage"):
                    source(page["backgroundImage"]["src"])
                for element in page["elements"]:
                    if not isinstance(element, dict):
                        raise ValueError("element")
                    if element.get("media", {}).get("poster"):
                        source(element["media"]["poster"])
                    if element.get("type") in ("photo", "audio", "video"):
                        source(element.get("src"))
                        if element["type"] in ("audio", "video"):
                            entry = entries.get(element["src"][12:])
                            if (
                                m["version"] != 5
                                or not entry
                                or entry["extension"] != "." + element["media"]["format"]
                            ):
                                raise ValueError("codec reference")

        check_doc(original)
        history = original.get("editHistory")
        if history is not None:
            if (
                not isinstance(history, dict)
                or history.get("version") != 1
                or not isinstance(history.get("past"), list)
                or not isinstance(history.get("future"), list)
                or len(history["past"]) + len(history["future"]) > 20
            ):
                raise ValueError("history")
            for step in history["past"] + history["future"]:
                if step["document"].get("editHistory") is not None:
                    raise ValueError("nested history")
                check_doc(step["document"])
        if seen != set(entries):
            raise ValueError("unreferenced media")
        for entry in m["media"]:
            remaining, digest = entry["size"], 2166136261
            while remaining:
                data = r.read(min(remaining, CHUNK))
                digest = checksum(data, digest)
                remaining -= len(data)
            if digest != r.u32():
                raise ValueError("original checksum")
        if r.position != row["bytes"]:
            raise ValueError("trailing bytes")
        sha, digest = hashlib.sha256(), 2166136261
        for part in db.execute(
            "SELECT payload FROM journal_sync_chunks WHERE upload=? ORDER BY position", (row["id"],)
        ):
            data = bytes(part[0])
            sha.update(data)
            digest = checksum(data, digest)
        if digest != row["checksum"] or sha.hexdigest() != row["sha256"]:
            raise ValueError("whole archive digest")
        return {
            "title": original["title"],
            "pages": len(original.get("pages", [original])),
            "media": len(entries),
        }
    except (
        ValueError,
        TypeError,
        KeyError,
        AttributeError,
        OverflowError,
        RecursionError,
        struct.error,
    ) as exc:
        raise error("SYNC_FORMAT", "原稿文件未通过范围或原件校验，本机资料仍保留。", 422) from exc
