"""Bounded private journal snapshots. Access follows the actual message, never a public URL."""

import hashlib
import json
import math
import re
import struct
from datetime import UTC, datetime, timedelta
from threading import BoundedSemaphore

from bird_business.community_store import blocked, member_card, missing
from bird_common.errors import ServiceError

CHUNK = 256 * 1024
MAX_META = 1024 * 1024
MAX_MEDIA = 32 * 1024 * 1024
MAX_ARCHIVE = MAX_META + MAX_MEDIA + 4096
OWNER_BYTES = 96 * 1024 * 1024
GLOBAL_BYTES = 512 * 1024 * 1024
VALIDATION_SLOTS = BoundedSemaphore(2)
SCHEMA = """
CREATE TABLE IF NOT EXISTS journal_books(id TEXT PRIMARY KEY,owner TEXT NOT NULL,reference TEXT NOT NULL,
 fingerprint TEXT NOT NULL,state TEXT NOT NULL,bytes INTEGER NOT NULL,checksum INTEGER NOT NULL,
 allow_export INTEGER NOT NULL,created TEXT NOT NULL,metadata TEXT NOT NULL,UNIQUE(owner,reference));
CREATE TABLE IF NOT EXISTS journal_movie_inputs(
 book TEXT PRIMARY KEY,owner TEXT NOT NULL,created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS journal_books_owner ON journal_books(owner,state,created);
CREATE TABLE IF NOT EXISTS journal_book_chunks(book TEXT NOT NULL,position INTEGER NOT NULL,
 payload BLOB NOT NULL,PRIMARY KEY(book,position));
CREATE TABLE IF NOT EXISTS journal_book_grants(book TEXT NOT NULL,message TEXT NOT NULL,
 PRIMARY KEY(book,message));
CREATE INDEX IF NOT EXISTS journal_book_message ON journal_book_grants(message);
CREATE TABLE IF NOT EXISTS journal_book_collection(owner TEXT NOT NULL,book TEXT NOT NULL,
 created TEXT NOT NULL,PRIMARY KEY(owner,book));
CREATE TABLE IF NOT EXISTS journal_book_publications(book TEXT PRIMARY KEY,status TEXT NOT NULL,
 revision TEXT NOT NULL,submitted TEXT NOT NULL,reviewed TEXT NOT NULL,reason TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS journal_book_public_status ON journal_book_publications(status,submitted,book);
"""


def install(db):
    db.executescript(SCHEMA)


def error(code, message, status=409):
    return ServiceError(code, message, status)


def checksum(data, initial=2166136261):
    for value in data:
        initial = ((initial ^ value) * 16777619) & 0xFFFFFFFF
    return initial


def movie_input(db, book):
    return db.execute("SELECT 1 FROM journal_movie_inputs WHERE book=?", (book,)).fetchone() is not None


def require_shareable(db, book):
    if movie_input(db, book):
        raise error("MOVIE_INPUT_PRIVATE", "视频导出素材不能共享，请分享原手帐或导出的视频。", 403)


def prune(db):
    expired_inputs = [
        r[0]
        for r in db.execute(
            "SELECT book FROM journal_movie_inputs WHERE julianday(created)<julianday('now','-24 hours')"
        )
    ]
    for book in expired_inputs:
        db.execute("DELETE FROM journal_book_chunks WHERE book=?", (book,))
        db.execute("DELETE FROM journal_books WHERE id=?", (book,))
        db.execute("DELETE FROM journal_movie_inputs WHERE book=?", (book,))
    cutoff = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
    expired = [
        r[0]
        for r in db.execute(
            "SELECT id FROM journal_books WHERE state IN ('staging','checking') AND created<?", (cutoff,)
        )
    ]
    for book in expired:
        db.execute("DELETE FROM journal_book_chunks WHERE book=?", (book,))
        db.execute("DELETE FROM journal_books WHERE id=?", (book,))


def owned(db, book, owner):
    row = db.execute("SELECT * FROM journal_books WHERE id=? AND owner=?", (book, owner)).fetchone()
    if row is None:
        raise missing()
    return row


def readable(db, book, owner):
    row = db.execute("SELECT * FROM journal_books WHERE id=? AND state='ready'", (book,)).fetchone()
    if row is None:
        raise missing()
    if row["owner"] == owner:
        return row
    if blocked(db, row["owner"], owner):
        raise missing()
    if db.execute(
        "SELECT 1 FROM journal_book_publications WHERE book=? AND status='approved'", (book,)
    ).fetchone():
        return row
    grant = db.execute(
        "SELECT 1 FROM journal_book_grants g JOIN messages m ON m.id=g.message "
        "WHERE g.book=? AND m.sender=? AND m.recipient=? AND NOT EXISTS "
        "(SELECT 1 FROM decisions d WHERE d.target=m.id AND d.status='report_removed') LIMIT 1",
        (book, row["owner"], owner),
    ).fetchone()
    if not grant:
        grant = db.execute(
            "SELECT 1 FROM journal_book_grants g JOIN group_messages m ON m.id=g.message "
            "JOIN bird_groups bg ON bg.id=m.room JOIN group_members gm ON gm.room=m.room WHERE "
            "g.book=? AND m.sender=? "
            "AND gm.member=? AND gm.state='joined' AND m.created>=gm.joined AND NOT EXISTS "
            "(SELECT 1 FROM decisions d WHERE d.target=m.id AND d.status='report_removed') LIMIT 1",
            (book, row["owner"], owner),
        ).fetchone()
    if not grant:
        raise missing()
    return row


def summary(db, row, owner):
    details = json.loads(row["metadata"])
    publication = db.execute(
        "SELECT status,revision,submitted,reviewed,reason FROM journal_book_publications WHERE book=?",
        (row["id"],),
    ).fetchone()
    return {
        **details,
        "id": row["id"],
        "state": row["state"],
        "bytes": row["bytes"],
        "checksum": row["checksum"],
        "allowExport": bool(row["allow_export"]),
        "owned": row["owner"] == owner,
        "reader": owner,
        "ownerName": member_card(db, row["owner"])["nickname"],
        "created": row["created"],
        "chunkBytes": CHUNK,
        "chunks": math.ceil(row["bytes"] / CHUNK),
        "nextChunk": db.execute(
            "SELECT count(*) FROM journal_book_chunks WHERE book=?", (row["id"],)
        ).fetchone()[0],
        "collected": bool(
            db.execute(
                "SELECT 1 FROM journal_book_collection WHERE owner=? AND book=?", (owner, row["id"])
            ).fetchone()
        ),
        "available": row["state"] == "ready",
        "public": bool(publication and publication["status"] == "approved" and row["state"] == "ready"),
        **(
            {"publication": dict(publication) if publication else {"status": "private"}}
            if row["owner"] == owner
            else {}
        ),
    }


def grant_message(db, book, message, owner):
    row = readable(db, book, owner)
    require_shareable(db, book)
    # Permission to read is not permission to redistribute a controlled online copy.
    if row["owner"] != owner:
        raise error("BOOK_OWNER_ONLY", "只有作者可以授予新的整本访问权限。", 403)
    db.execute("INSERT INTO journal_book_grants VALUES(?,?)", (book, message))
    return {
        "kind": "book",
        "id": book,
        "title": json.loads(row["metadata"])["title"],
        "hasPhoto": False,
        "available": True,
    }


def card_summary(db, display, owner):
    try:
        row = readable(db, display["id"], owner)
    except ServiceError:
        return {**display, "title": "共享手帐已不可访问", "available": False, "canForward": False}
    return {
        **display,
        "title": json.loads(row["metadata"])["title"],
        "available": True,
        "canForward": row["owner"] == owner,
    }


class Reader:
    def __init__(self, db, book, total):
        self.db, self.book, self.total = db, book, total
        self.position, self.index, self.cached = 0, -1, b""

    def read(self, size):
        if size < 0 or size > MAX_META or self.position + size > self.total:
            raise ValueError("size")
        result = bytearray()
        while size:
            index, offset = divmod(self.position, CHUNK)
            if index != self.index:
                row = self.db.execute(
                    "SELECT payload FROM journal_book_chunks WHERE book=? AND position=?", (self.book, index)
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


def strict_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON key")
        result[key] = value
    return result


def invalid_constant(value):
    raise ValueError("non-finite JSON number")


def validate(db, row):
    """Check the transport container in bounded reads; the native reader also validates its full model."""
    r = Reader(db, row["id"], row["bytes"])
    try:
        if r.read(8) != b"BIRDRO01":
            raise ValueError("magic")
        length = r.u32()
        if not 1 <= length <= MAX_META:
            raise ValueError("manifest")
        raw = r.read(length)
        if checksum(raw) != r.u32():
            raise ValueError("metadata checksum")
        m = json.loads(raw, object_pairs_hook=strict_object, parse_constant=invalid_constant)
        if m.get("kind") != "bird-assistant-readonly-journal" or m.get("version") not in (1, 2, 3):
            raise ValueError("version")
        doc, media = m["document"], m["media"]
        if (
            not isinstance(doc, dict)
            or not isinstance(media, list)
            or len(media) > 128
            or doc.get("editHistory")
        ):
            raise ValueError("document")
        if not isinstance(doc.get("title"), str) or len(doc["title"]) > 1000:
            raise ValueError("title")
        if not isinstance(m.get("author"), str) or len(m["author"]) > 80:
            raise ValueError("author")
        if doc.get("version") == 2:
            pages = doc["pages"]
            if not isinstance(pages, list) or not 1 <= len(pages) <= 32:
                raise ValueError("pages")
        elif doc.get("version") == 1:
            pages = [doc]
        else:
            raise ValueError("model version")
        playback = doc.get("playback")
        if playback is not None:
            if (
                m["version"] != 3
                or not isinstance(playback, dict)
                or set(playback) - {"version", "mode", "soundtrack"}
                or type(playback.get("version")) is not int
                or playback["version"] != 1
                or playback.get("mode") not in ("single", "layered")
            ):
                raise ValueError("playback settings")
            music = playback.get("soundtrack")
            if "soundtrack" in playback and (
                not isinstance(music, dict)
                or set(music) != {"pageId", "elementId", "volume", "loop"}
                or any(
                    not isinstance(music[k], str) or not 1 <= len(music[k]) <= 200
                    for k in ("pageId", "elementId")
                )
                or type(music["volume"]) not in (int, float)
                or not 0 <= music["volume"] <= 1
                or type(music["loop"]) is not bool
                or not any(
                    (page.get("id") if doc["version"] == 2 else doc.get("id", "") + "-page")
                    == music["pageId"]
                    and any(
                        e.get("id") == music["elementId"] and e.get("type") == "audio"
                        for e in page.get("elements", [])
                    )
                    for page in pages
                )
            ):
                raise ValueError("soundtrack reference")
        entries, total = {}, 0
        for entry in media:
            ident, extension, size = entry["id"], entry["extension"], entry["size"]
            if (
                not isinstance(ident, str)
                or not re.fullmatch(r"media-[0-9]{1,3}", ident)
                or "bird-readonly:" + ident in entries
            ):
                raise ValueError("id")
            if extension not in (
                ".jpg",
                ".png",
                ".webp",
                ".gif",
                ".bmp",
                ".heic",
                ".heif",
                ".mp4",
                ".mov",
                ".mp3",
                ".m4a",
                ".aac",
                ".wav",
                ".ogg",
            ):
                raise ValueError("extension")
            if type(size) is not int or not 1 <= size <= MAX_MEDIA:
                raise ValueError("media size")
            entries["bird-readonly:" + ident] = entry
            total += size
        if total > MAX_MEDIA or r.position + total + 4 * len(media) != row["bytes"]:
            raise ValueError("total")
        refs, clips = set(), 0

        def reference(value):
            if value not in entries:
                raise ValueError("external media")
            refs.add(value)

        for page in pages:
            elements = page.get("elements")
            if not isinstance(elements, list) or len(elements) > 300:
                raise ValueError("elements")
            bg = page.get("backgroundImage")
            if bg:
                reference(bg["src"])
            for item in elements:
                kind = item.get("type")
                if kind == "photo":
                    reference(item["src"])
                elif kind in ("audio", "video"):
                    clips += 1
                    clip = item["media"]
                    reference(item["src"])
                    if m["version"] < 2 or entries[item["src"]]["extension"] != "." + clip["format"]:
                        raise ValueError("clip format")
                    if clip.get("poster"):
                        reference(clip["poster"])
        if clips > 12 or refs != set(entries):
            raise ValueError("unused media")
        for entry in media:
            remaining, hashed = entry["size"], 2166136261
            while remaining:
                part = r.read(min(remaining, CHUNK))
                remaining -= len(part)
                hashed = checksum(part, hashed)
            if hashed != r.u32():
                raise ValueError("media checksum")
        if r.position != row["bytes"]:
            raise ValueError("trailing")
        hashed, sha = 2166136261, hashlib.sha256()
        for (payload,) in db.execute(
            "SELECT payload FROM journal_book_chunks WHERE book=? ORDER BY position", (row["id"],)
        ):
            hashed = checksum(payload, hashed)
            sha.update(payload)
        if hashed != row["checksum"]:
            raise ValueError("archive checksum")
        return {
            "title": doc["title"],
            "pages": len(pages),
            "clips": clips,
            "sha256": sha.hexdigest(),
            "fileVersion": m["version"],
        }
    except (ValueError, KeyError, TypeError, AttributeError, RecursionError, struct.error):
        raise error("BOOK_FORMAT", "整本文件未通过校验，尚未共享；本机原稿仍保留。", 422) from None
