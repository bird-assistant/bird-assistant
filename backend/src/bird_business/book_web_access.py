"""Scoped browser reading: explicit pairing and independently reviewed anonymous access."""

from __future__ import annotations

import hashlib
import hmac
import json
import math
import secrets
import time
from urllib.parse import urlsplit

from bird_business import book_storage as b
from bird_business.community_store import member_card, now, uid

PAIR_SECONDS = 300
SESSION_SECONDS = 1800
SCHEMA = """
CREATE TABLE IF NOT EXISTS journal_web_sessions(
 secret_hash TEXT PRIMARY KEY,code_hash TEXT UNIQUE NOT NULL,book TEXT NOT NULL,
 reader TEXT,state TEXT NOT NULL,created REAL NOT NULL,expires REAL NOT NULL);
CREATE INDEX IF NOT EXISTS journal_web_readers ON journal_web_sessions(reader,book,state,expires);
CREATE TABLE IF NOT EXISTS journal_web_limits(
 scope TEXT NOT NULL,subject TEXT NOT NULL,window INTEGER NOT NULL,count INTEGER NOT NULL,
 PRIMARY KEY(scope,subject,window));
CREATE TABLE IF NOT EXISTS journal_web_publications(
 book TEXT PRIMARY KEY,status TEXT NOT NULL,revision TEXT NOT NULL,public_revision TEXT NOT NULL,
 sha256 TEXT NOT NULL,submitted TEXT NOT NULL,reviewed TEXT NOT NULL,reason TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journal_web_reports(
 id TEXT PRIMARY KEY,book TEXT NOT NULL,reason TEXT NOT NULL,created TEXT NOT NULL);
"""


def install(db):
    db.executescript(SCHEMA)


def stamp():
    return time.time()


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def cookie_name(book):
    return "bird_book_" + book[5:17]


def cookie_path(book):
    return "/reading/api/" + book


def csrf(secret, book):
    return digest("bird-reader-csrf:" + secret + ":" + book)


def code(secret):
    alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    number = int(digest("bird-reader-code:" + secret)[:10], 16)
    result = ""
    for _ in range(8):
        number, index = divmod(number, len(alphabet))
        result += alphabet[index]
    return result[:4] + "-" + result[4:]


def normalized_code(value):
    return value.upper().replace("-", "").replace(" ", "")


def configured(settings):
    if not settings.journal_web_origin:
        raise b.error("WEB_NOT_CONFIGURED", "网页阅读域名尚未配置，仍可在小程序或整本文件中阅读。", 503)
    return settings.journal_web_origin.rstrip("/")


def check_origin(request):
    origin = configured(request.app.state.settings)
    if request.headers.get("origin") != origin:
        raise b.error("WEB_ORIGIN", "请从当前羽迹阅读网页重新操作。", 403)


def request_secret(request, book):
    value = request.cookies.get(cookie_name(book), "")
    return value if len(value) == 43 and all(c.isalnum() or c in "-_" for c in value) else ""


def check_csrf(request, book):
    check_origin(request)
    secret = request_secret(request, book)
    if not secret or not hmac.compare_digest(request.headers.get("x-reader-csrf", ""), csrf(secret, book)):
        raise b.error("WEB_CSRF", "阅读会话已变化，请重新打开网页。", 403)
    return secret


def ip_key(request):
    address = request.client.host if request.client else "unknown"
    key = request.app.state.settings.mobile_signing_key or "local-reader-development"
    return hmac.new(key.encode(), address.encode(), hashlib.sha256).hexdigest()


def limited(db, scope, subject, maximum, seconds=3600):
    current = int(stamp())
    db.execute("DELETE FROM journal_web_limits WHERE window<?", (current - 172800,))
    window = current // seconds * seconds
    row = db.execute(
        "SELECT count FROM journal_web_limits WHERE scope=? AND subject=? AND window=?",
        (scope, subject, window),
    ).fetchone()
    if row and row[0] >= maximum:
        raise b.error("WEB_RATE_LIMIT", "操作较多，请稍后再试。", 429)
    db.execute(
        "INSERT INTO journal_web_limits VALUES(?,?,?,1) ON CONFLICT(scope,subject,window) "
        "DO UPDATE SET count=count+1",
        (scope, subject, window),
    )


def live_session(db, request, book):
    secret = request_secret(request, book)
    if not secret:
        return None
    return db.execute(
        "SELECT * FROM journal_web_sessions WHERE secret_hash=? AND book=? AND expires>? "
        "AND state IN ('pending','approved')",
        (digest(secret), book, stamp()),
    ).fetchone()


def public_revision(db, book):
    return db.execute(
        "SELECT revision FROM journal_book_publications WHERE book=? AND status='approved'", (book,)
    ).fetchone()


def web_publication(db, row):
    state = db.execute("SELECT * FROM journal_web_publications WHERE book=?", (row["id"],)).fetchone()
    if not state:
        return {"status": "private"}
    public = public_revision(db, row["id"])
    status = state["status"]
    if status in {"pending", "approved"} and (
        row["state"] != "ready"
        or not public
        or public[0] != state["public_revision"]
        or json.loads(row["metadata"]).get("sha256") != state["sha256"]
    ):
        status = "expired"
    return {
        "status": status,
        "revision": state["revision"],
        "publicationRevision": state["public_revision"],
        "submitted": state["submitted"],
        "reviewed": state["reviewed"],
        "reason": state["reason"],
    }


def authorized(db, request, book):
    """Every manifest, media range and stream chunk checks the live authority again."""
    configured(request.app.state.settings)
    session = live_session(db, request, book)
    if session and session["state"] == "approved":
        try:
            row = b.readable(db, book, session["reader"])
            b.require_shareable(db, book)
            return row, session["reader"]
        except b.ServiceError:
            raise b.error("WEB_ACCESS_ENDED", "当前阅读权限已结束，请回小程序重新核对。", 410) from None
    row = db.execute("SELECT * FROM journal_books WHERE id=? AND state='ready'", (book,)).fetchone()
    if row and web_publication(db, row)["status"] == "approved":
        b.require_shareable(db, book)
        return row, None
    # Do not reveal the title, owner or existence of a private/unknown identifier.
    raise b.error("WEB_PAIR_REQUIRED", "请在小程序中确认这一次网页阅读。", 401)


def start_pair(db, request, response, book):
    check_origin(request)
    old = live_session(db, request, book)
    if old and old["state"] == "approved":
        try:
            b.readable(db, book, old["reader"])
            b.require_shareable(db, book)
        except b.ServiceError:
            db.execute(
                "UPDATE journal_web_sessions SET state='closed' WHERE secret_hash=?", (old["secret_hash"],)
            )
            old = None
    if old:
        secret = request_secret(request, book)
    else:
        limited(db, "pair", ip_key(request), 30)
        db.execute("DELETE FROM journal_web_sessions WHERE expires<=? OR state='closed'", (stamp(),))
        if db.execute("SELECT count(*) FROM journal_web_sessions").fetchone()[0] >= 1000:
            raise b.error("WEB_BUSY", "网页阅读正忙，请稍后重试。", 429)
        secret = secrets.token_urlsafe(32)
        db.execute(
            "INSERT INTO journal_web_sessions VALUES(?,?,?,NULL,'pending',?,?)",
            (digest(secret), digest(normalized_code(code(secret))), book, stamp(), stamp() + PAIR_SECONDS),
        )
        old = live_by_secret(db, secret, book)
    response.set_cookie(
        cookie_name(book),
        secret,
        max_age=SESSION_SECONDS,
        path=cookie_path(book),
        secure=urlsplit(request.app.state.settings.journal_web_origin).scheme == "https",
        httponly=True,
        samesite="strict",
    )
    return {
        "state": "ready" if old["state"] == "approved" else "pending",
        "code": code(secret) if old["state"] == "pending" else "",
        "expiresIn": max(0, int(old["expires"] - stamp())),
        "csrf": csrf(secret, book),
    }


def live_by_secret(db, secret, book):
    return db.execute(
        "SELECT * FROM journal_web_sessions WHERE secret_hash=? AND book=?", (digest(secret), book)
    ).fetchone()


def approve_pair(db, book, body, reader):
    row = b.readable(db, book, reader)
    b.require_shareable(db, book)
    if not body.consent or json.loads(row["metadata"])["sha256"] != body.sha256:
        raise b.error("WEB_CONSENT", "请核对当前整本版本并明确确认网页阅读。")
    pair = db.execute(
        "SELECT * FROM journal_web_sessions WHERE code_hash=? AND book=? AND expires>?",
        (digest(normalized_code(body.code)), book, stamp()),
    ).fetchone()
    if not pair or pair["state"] not in {"pending", "approved"}:
        raise b.error("WEB_CODE_EXPIRED", "阅读码已过期或不属于这本手帐，请从网页重新生成。")
    if pair["state"] == "approved":
        if pair["reader"] != reader:
            raise b.error("WEB_CODE_USED", "阅读码已经使用，请在网页重新开始。")
        expires = pair["expires"]
    else:
        if (
            db.execute(
                "SELECT count(*) FROM journal_web_sessions WHERE reader=? AND state='approved' AND expires>?",
                (reader, stamp()),
            ).fetchone()[0]
            >= 8
        ):
            raise b.error("WEB_SESSION_LIMIT", "网页阅读会话较多，请先结束不再使用的网页。", 429)
        expires = stamp() + SESSION_SECONDS
        db.execute(
            "UPDATE journal_web_sessions SET state='approved',reader=?,expires=? WHERE secret_hash=?",
            (reader, expires, pair["secret_hash"]),
        )
    return {"authorized": True, "expiresIn": max(0, min(SESSION_SECONDS, math.ceil(expires - stamp())))}


def owner_state(db, row, reader, origin):
    own = row["owner"] == reader
    state = web_publication(db, row) if own else {"status": "private"}
    return {
        "version": 1,
        "id": row["id"],
        "reader": reader,
        "readerName": member_card(db, reader)["nickname"],
        "title": json.loads(row["metadata"])["title"],
        "sha256": json.loads(row["metadata"])["sha256"],
        "owned": own,
        "allowExport": bool(row["allow_export"]),
        "communityPublic": bool(public_revision(db, row["id"])),
        "publicationRevision": public_revision(db, row["id"])[0]
        if own and public_revision(db, row["id"])
        else "",
        "webPublication": state,
        "url": origin + "/reading/" + row["id"],
        "sessions": db.execute(
            "SELECT count(*) FROM journal_web_sessions WHERE reader=? AND book=? AND state='approved' "
            "AND expires>?",
            (reader, row["id"], stamp()),
        ).fetchone()[0],
        "sessionMinutes": SESSION_SECONDS // 60,
        "author": member_card(db, row["owner"])["nickname"],
    }


def submit_public(db, row, body, reader):
    public = public_revision(db, row["id"])
    sha = json.loads(row["metadata"])["sha256"]
    if (
        row["owner"] != reader
        or not body.consent
        or not public
        or public[0] != body.publicationRevision
        or sha != body.sha256
    ):
        raise b.error("WEB_PUBLIC_CONSENT", "先核对当前社区公开版本，再单独确认网页公开范围。")
    current = web_publication(db, row)
    if current["status"] in {"pending", "approved"}:
        return
    limited(db, "public-submit", reader, 20, 86400)
    db.execute(
        "INSERT INTO journal_web_publications VALUES(?,'pending',?,?,?,?,'','') "
        "ON CONFLICT(book) DO UPDATE SET status='pending',revision=excluded.revision,"
        "public_revision=excluded.public_revision,sha256=excluded.sha256,submitted=excluded.submitted,"
        "reviewed='',reason=''",
        (row["id"], uid("webreview"), public[0], sha, now()),
    )
