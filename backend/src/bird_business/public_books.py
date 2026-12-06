"""Explicit whole-book public consent, staff review and live revocation.

Authenticated readers use the existing immutable/chunk-checked book transport.
Public approval never enables independent export or anonymous media URLs.
"""

import base64
import json
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import Field, StrictBool

from bird_business import book_storage as b
from bird_business.books import BookID, Input, Position, private_response
from bird_business.community import DB, Member, log_decision, reviewer
from bird_business.community_store import now, uid

router = APIRouter(
    prefix="/api/v1/community/book-publications",
    tags=["public-journal-books"],
    dependencies=[Depends(private_response)],
)
Staff = Annotated[str, Depends(reviewer)]


class Consent(Input):
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    consent: StrictBool


class Decision(Input):
    status: Literal["approved", "rejected"]
    revision: str = Field(pattern=r"^bookreview_[0-9a-f]{32}$")
    sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    reason: str = Field(default="", max_length=300)


class Report(Input):
    reason: str = Field(min_length=1, max_length=300)


def ready(db, book):
    row = db.execute("SELECT * FROM journal_books WHERE id=? AND state='ready'", (book,)).fetchone()
    if row is None:
        raise b.missing()
    return row


@router.get("")
def public_list(database: DB, reader: Member, offset: Annotated[int, Query(ge=0, le=10000)] = 0):
    with database.transaction() as db:
        # Blocks are filtered before pagination, so a hidden author cannot leave gaps.
        rows = db.execute(
            "SELECT b.* FROM journal_book_publications p JOIN journal_books b ON b.id=p.book "
            "WHERE p.status='approved' AND b.state='ready' AND NOT EXISTS "
            "(SELECT 1 FROM blocks x WHERE (x.owner=b.owner AND x.member=?) "
            "OR (x.owner=? AND x.member=b.owner)) ORDER BY p.submitted DESC,p.book DESC LIMIT 21 OFFSET ?",
            (reader, reader, offset),
        ).fetchall()
        return {"items": [b.summary(db, row, reader) for row in rows[:20]], "more": len(rows) > 20}


@router.post("/{book}")
def submit(book: BookID, body: Consent, database: DB, owner: Member):
    with database.transaction() as db:
        row = b.owned(db, book, owner)
        b.require_shareable(db, book)
        if row["state"] != "ready":
            raise b.missing()
        if not body.consent or json.loads(row["metadata"])["sha256"] != body.sha256:
            raise b.error("BOOK_PUBLIC_CONSENT", "请确认当前整本版本及公开原件的范围。")
        publication = db.execute("SELECT * FROM journal_book_publications WHERE book=?", (book,)).fetchone()
        if publication and publication["status"] in {"pending", "approved"}:
            return b.summary(db, row, owner)
        count = db.execute(
            "SELECT count(*) FROM decisions d JOIN journal_books b ON b.id=d.target "
            "WHERE b.owner=? AND d.status='book_public_pending' AND substr(d.created,1,10)=substr(?,1,10)",
            (owner, now()),
        ).fetchone()[0]
        if count >= 20:
            raise b.error("BOOK_PUBLIC_LIMIT", "今天提交较多，请明天再试。", 429)
        db.execute(
            "INSERT INTO journal_book_publications VALUES(?,'pending',?,?,'','') "
            "ON CONFLICT(book) DO UPDATE SET status='pending',revision=excluded.revision,"
            "submitted=excluded.submitted,reviewed='',reason=''",
            (book, uid("bookreview"), now()),
        )
        log_decision(db, book, "book_public_pending", owner)
        return b.summary(db, row, owner)


@router.delete("/{book}")
def withdraw_public(book: BookID, database: DB, owner: Member):
    with database.transaction() as db:
        row = b.owned(db, book, owner)
        if row["state"] != "ready":
            raise b.missing()
        changed = db.execute(
            "UPDATE journal_book_publications SET status='withdrawn',reviewed=?,reason='' "
            "WHERE book=? AND status!='withdrawn'",
            (now(), book),
        ).rowcount
        if changed:
            log_decision(db, book, "book_public_withdrawn", owner)
        return b.summary(db, row, owner)


@router.get("/moderation/queue")
def moderation_queue(database: DB, staff: Staff):
    with database.transaction() as db:
        rows = db.execute(
            "SELECT b.* FROM journal_book_publications p JOIN journal_books b ON b.id=p.book "
            "WHERE p.status='pending' AND b.state='ready' ORDER BY p.submitted,p.book LIMIT 100"
        ).fetchall()
        reports = db.execute(
            "SELECT b.*,r.reason reported_reason,r.created reported_at FROM reports r "
            "JOIN journal_books b ON b.id=r.target JOIN journal_book_publications p ON p.book=b.id "
            "WHERE p.status='approved' AND b.state='ready' ORDER BY r.created DESC LIMIT 100"
        ).fetchall()
        return {
            "items": [b.summary(db, row, row["owner"]) for row in rows],
            "reports": [
                {
                    "book": b.summary(db, row, row["owner"]),
                    "reason": row["reported_reason"],
                    "created": row["reported_at"],
                }
                for row in reports
            ],
        }


@router.post("/{book}/reports")
def report_public(book: BookID, body: Report, database: DB, reader: Member):
    with database.transaction() as db:
        row = b.readable(db, book, reader)
        if row["owner"] == reader or not b.summary(db, row, reader)["public"]:
            raise b.missing()
        reason = body.reason.strip()
        if not reason:
            raise b.error("BOOK_REPORT_REASON", "请填写举报说明。", 422)
        count = db.execute(
            "SELECT count(*) FROM reports WHERE owner=? AND substr(created,1,10)=substr(?,1,10)",
            (reader, now()),
        ).fetchone()[0]
        if count >= 100:
            raise b.error("BOOK_REPORT_LIMIT", "今天提交较多，请稍后再试。", 429)
        db.execute("INSERT OR IGNORE INTO reports VALUES(?,?,?,?)", (reader, book, reason, now()))
        return {"received": True}


@router.get("/{book}/review/chunks/{position}")
def review_chunk(book: BookID, position: Position, database: DB, staff: Staff):
    with database.transaction() as db:
        ready(db, book)
        if not db.execute(
            "SELECT 1 FROM journal_book_publications WHERE book=? AND status IN ('pending','approved')",
            (book,),
        ).fetchone():
            raise b.missing()
        row = db.execute(
            "SELECT payload FROM journal_book_chunks WHERE book=? AND position=?", (book, position)
        ).fetchone()
        if row is None:
            raise b.missing()
        data = bytes(row[0])
        return {
            "position": position,
            "bytes": len(data),
            "checksum": b.checksum(data),
            "data": base64.b64encode(data).decode(),
        }


@router.post("/{book}/review")
def review(book: BookID, body: Decision, database: DB, staff: Staff):
    with database.transaction() as db:
        row = ready(db, book)
        publication = db.execute("SELECT * FROM journal_book_publications WHERE book=?", (book,)).fetchone()
        if (
            not publication
            or publication["revision"] != body.revision
            or json.loads(row["metadata"])["sha256"] != body.sha256
            or publication["status"]
            not in ({"pending"} if body.status == "approved" else {"pending", "approved"})
        ):
            raise b.error("BOOK_REVIEW_STALE", "版本或审核状态已变化，请重新读取待审列表。")
        db.execute(
            "UPDATE journal_book_publications SET status=?,reviewed=?,reason=? WHERE book=?",
            (body.status, now(), body.reason.strip(), book),
        )
        log_decision(db, book, "book_public_" + body.status, staff)
        return {"id": book, "status": body.status, "revision": body.revision}
