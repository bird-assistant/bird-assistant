"""A discussion card references one inspected public-book revision; it grants no new access."""

import json
import re

from bird_business.book_storage import error
from bird_business.community_store import blocked
from bird_common.errors import ServiceError

BOOK_ID = re.compile(r"^book_[0-9a-f]{32}$")


def unavailable(reference, *, login=False):
    book = reference.get("id", "") if isinstance(reference, dict) else ""
    return {
        "id": book if isinstance(book, str) and BOOK_ID.fullmatch(book) else "",
        "available": False,
        "title": "登录后确认整本访问" if login else "整本已不可公开访问",
        "loginRequired": login,
    }


def approved(db, book):
    if not BOOK_ID.fullmatch(book):
        raise error("BOOK_POST_UNAVAILABLE", "请选择已通过公开审核的整本手帐。")
    row = db.execute(
        "SELECT b.*,p.revision public_revision FROM journal_books b "
        "JOIN journal_book_publications p ON p.book=b.id "
        "WHERE b.id=? AND b.state='ready' AND p.status='approved'",
        (book,),
    ).fetchone()
    if row is None:
        raise error("BOOK_POST_UNAVAILABLE", "整本公开状态已变化，请重新确认；帖子草稿仍保留。")
    return row


def bind(db, book, owner):
    row = approved(db, book)
    if row["owner"] != owner:
        raise error("BOOK_POST_AUTHOR", "只能将自己公开的整本附到新帖。", 403)
    return {"id": book, "revision": row["public_revision"], "sha256": json.loads(row["metadata"])["sha256"]}


def recheck(db, reference, owner):
    current = bind(db, reference["id"], owner)
    if current != reference:
        raise error("BOOK_POST_CHANGED", "整本审核版本已变化，请重新预览。")


def card(db, reference, viewer):
    if not isinstance(reference, dict) or not isinstance(reference.get("id"), str):
        return unavailable(reference)
    if viewer is None:
        return unavailable(reference, login=True)
    try:
        row = approved(db, reference["id"])
    except ServiceError:
        return unavailable(reference)
    if row["public_revision"] != reference.get("revision") or blocked(db, row["owner"], viewer):
        return unavailable(reference)
    meta = json.loads(row["metadata"])
    if meta["sha256"] != reference.get("sha256"):
        return unavailable(reference)
    return {
        "id": row["id"],
        "available": True,
        "title": meta["title"],
        "pages": meta["pages"],
        "allowExport": bool(row["allow_export"]),
        "loginRequired": False,
    }
