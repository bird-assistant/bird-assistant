"""Independent username/email + password accounts with rotating refresh sessions and WeChat adoption."""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
import time
import uuid
from collections import OrderedDict, deque
from threading import Lock

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from bird_business.community_store import one, uid
from bird_common.errors import ServiceError


def _ensure_member(db, subject: str) -> str:
    db.execute("INSERT OR IGNORE INTO members VALUES(?,?)", (uid("bird"), subject))
    return one(db, "SELECT id FROM members WHERE subject=?", subject)["id"]


ROOT = "/api/v1/community/android/auth"
router = APIRouter(prefix=ROOT, tags=["android-native-auth"])

ACCESS_TTL = 86400  # 24 hours
REFRESH_TTL = 90 * 86400  # 90 days
MAX_SESSIONS_PER_USER = 10
SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 32

USERNAME_RE = re.compile(r"^[a-zA-Z0-9_.-]{3,32}$")
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,32}$")
HANDLE_RE = re.compile(r"^[a-z0-9_]{3,20}$")


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=SCRYPT_DKLEN
    )
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, n_s, r_s, p_s, salt_hex, expected_hex = stored.split("$")
        if algo != "scrypt":
            return False
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=int(n_s),
            r=int(r_s),
            p=int(p_s),
            dklen=len(bytes.fromhex(expected_hex)),
        )
        return hmac.compare_digest(derived.hex(), expected_hex)
    except (ValueError, TypeError):
        return False


def install(store) -> None:
    with store.transaction() as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS native_accounts("
            "subject TEXT PRIMARY KEY, "
            "username TEXT UNIQUE NOT NULL, "
            "email TEXT UNIQUE, "
            "password_hash TEXT NOT NULL, "
            "created_at INTEGER NOT NULL, "
            "updated_at INTEGER NOT NULL)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS native_sessions("
            "token_hash TEXT PRIMARY KEY, "
            "refresh_hash TEXT UNIQUE NOT NULL, "
            "subject TEXT NOT NULL, "
            "device_label TEXT NOT NULL, "
            "expires_at INTEGER NOT NULL, "
            "refresh_expires_at INTEGER NOT NULL, "
            "revoked INTEGER NOT NULL DEFAULT 0, "
            "created_at INTEGER NOT NULL, "
            "last_used_at INTEGER NOT NULL)"
        )
        db.execute("CREATE INDEX IF NOT EXISTS idx_native_sessions_subject ON native_sessions(subject)")


class AuthLimiter:
    def __init__(self) -> None:
        self._lock = Lock()
        self._buckets: OrderedDict[str, deque[float]] = OrderedDict()

    def check(self, key: str, limit: int, window_seconds: int) -> None:
        now = time.monotonic()
        with self._lock:
            q = self._buckets.setdefault(key, deque())
            self._buckets.move_to_end(key)
            while q and q[0] < now - window_seconds:
                q.popleft()
            if len(q) >= limit:
                raise ServiceError("AUTH_RATE_LIMITED", "操作过于频繁，请稍后再试", 429)
            q.append(now)
            while len(self._buckets) > 1024:
                self._buckets.popitem(last=False)


def _client_ip(request: Request) -> str:
    forwarded = (request.headers.get("x-forwarded-for") or "").split(",", 1)[0].strip()
    return (forwarded or (request.client.host if request.client else "unknown"))[:64]


def _require_enabled(request: Request) -> None:
    cfg = request.app.state.settings
    if not getattr(cfg, "android_native_auth", False) or cfg.allow_anonymous:
        raise ServiceError("NATIVE_AUTH_DISABLED", "独立账号登录暂未开启", 503)


def _normalize_username(value: str) -> str:
    cleaned = value.strip()
    if not USERNAME_RE.fullmatch(cleaned):
        raise ServiceError("INVALID_USERNAME", "用户名需为 3 至 32 位字母、数字、下划线、点或短横线", 422)
    return cleaned.lower()


def _normalize_email(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip().lower()
    if not cleaned:
        return None
    if not EMAIL_RE.fullmatch(cleaned):
        raise ServiceError("INVALID_EMAIL", "邮箱格式无效", 422)
    return cleaned


def _validate_password(password: str) -> None:
    if len(password) < 8 or len(password) > 128:
        raise ServiceError("INVALID_PASSWORD", "密码长度需为 8 至 128 位", 422)
    if any(ord(c) < 32 for c in password):
        raise ServiceError("INVALID_PASSWORD", "密码包含不支持的控制字符", 422)


def _issue_session(db, subject: str, device_label: str) -> dict:
    now_ts = int(time.time())
    access = "yn1." + secrets.token_urlsafe(32)
    refresh = "yr1." + secrets.token_urlsafe(32)
    label = (device_label or "Android").strip()[:64] or "Android"
    # Prune expired sessions and cap concurrent active sessions per user.
    db.execute(
        "DELETE FROM native_sessions WHERE subject=? "
        "AND (revoked=1 AND last_used_at<? OR refresh_expires_at<?)",
        (subject, now_ts - 7 * 86400, now_ts),
    )
    active = db.execute(
        "SELECT token_hash FROM native_sessions WHERE subject=? AND revoked=0 ORDER BY last_used_at DESC",
        (subject,),
    ).fetchall()
    for stale in active[MAX_SESSIONS_PER_USER - 1 :]:
        db.execute("UPDATE native_sessions SET revoked=1 WHERE token_hash=?", (stale["token_hash"],))
    db.execute(
        "INSERT INTO native_sessions VALUES(?,?,?,?,?,?,0,?,?)",
        (
            _digest(access),
            _digest(refresh),
            subject,
            label,
            now_ts + ACCESS_TTL,
            now_ts + REFRESH_TTL,
            now_ts,
            now_ts,
        ),
    )
    return {
        "accessToken": access,
        "refreshToken": refresh,
        "expiresIn": ACCESS_TTL,
        "refreshExpiresIn": REFRESH_TTL,
        "tokenType": "Bearer",
    }


def _native_bearer(request: Request) -> str:
    token = request.app.state.auth._bearer(request.headers.get("authorization"))
    if not token or not token.startswith("yn1."):
        raise ServiceError("AUTH_REQUIRED", "请使用独立账号登录", 401)
    return token


def verify_native_token(request: Request, token: str) -> str:
    _require_enabled(request)
    now_ts = int(time.time())
    h = _digest(token)
    with request.app.state.community.transaction() as db:
        row = db.execute(
            "SELECT subject, expires_at, revoked FROM native_sessions WHERE token_hash=?", (h,)
        ).fetchone()
        if not row or row["revoked"] or row["expires_at"] <= now_ts:
            raise ServiceError("AUTH_INVALID", "登录会话已过期或已退出，请刷新或重新登录", 401)
        db.execute("UPDATE native_sessions SET last_used_at=? WHERE token_hash=?", (now_ts, h))
        return row["subject"]


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=8, max_length=128)
    email: str | None = Field(default=None, max_length=254)
    nickname: str = Field(default="", max_length=24)
    deviceLabel: str = Field(default="Android", max_length=64)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    account: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    deviceLabel: str = Field(default="Android", max_length=64)


class RefreshRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    refreshToken: str = Field(min_length=20, max_length=128)
    deviceLabel: str = Field(default="", max_length=64)


class LogoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    all: StrictBool = False


class PasswordChangeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    currentPassword: str = Field(min_length=1, max_length=128)
    newPassword: str = Field(min_length=8, max_length=128)


class AdoptWechatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    code: str = Field(pattern=r"^[A-Z2-9]{12}$")
    username: str = Field(min_length=3, max_length=32)
    password: str = Field(min_length=8, max_length=128)
    email: str | None = Field(default=None, max_length=254)
    deviceLabel: str = Field(default="Android", max_length=64)


@router.post("/register", status_code=201)
def register(body: RegisterRequest, request: Request, response: Response):
    _require_enabled(request)
    response.headers["Cache-Control"] = "no-store"
    request.app.state.native_auth_limiter.check("reg:" + _client_ip(request), 8, 600)
    username = _normalize_username(body.username)
    email = _normalize_email(body.email)
    _validate_password(body.password)
    pw_hash = hash_password(body.password)
    subject = "mobile:" + hashlib.sha256(f"native:{uuid.uuid4().hex}".encode()).hexdigest()[:32]
    now_ts = int(time.time())
    with request.app.state.community.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT 1 FROM native_accounts WHERE username=?", (username,)).fetchone():
            raise ServiceError("USERNAME_TAKEN", "该用户名已被注册", 409)
        if email and db.execute("SELECT 1 FROM native_accounts WHERE email=?", (email,)).fetchone():
            raise ServiceError("EMAIL_TAKEN", "该邮箱已被注册", 409)
        member_id = _ensure_member(db, subject)
        db.execute(
            "INSERT INTO native_accounts VALUES(?,?,?,?,?,?)",
            (subject, username, email, pw_hash, now_ts, now_ts),
        )
        if body.nickname:
            handle = re.sub(r"[^a-z0-9_]", "_", username)[:20]
            if not HANDLE_RE.fullmatch(handle):
                handle = "yuji_" + member_id[-8:]
            if db.execute("SELECT 1 FROM profiles WHERE handle=?", (handle,)).fetchone():
                handle = "yuji_" + member_id[-8:]
            db.execute(
                "INSERT OR IGNORE INTO profiles(member,handle,nickname,avatar,bio,discoverable,dm,bookmarks) "
                "VALUES(?,?,?,?,?,?,?,?)",
                (member_id, handle, body.nickname[:24], "bird-whiteeye", "", 1, "everyone", "private"),
            )
        tokens = _issue_session(db, subject, body.deviceLabel)
    return {
        **tokens,
        "account": {"id": member_id, "username": username, "email": email},
    }


@router.post("/login")
def login(body: LoginRequest, request: Request, response: Response):
    _require_enabled(request)
    response.headers["Cache-Control"] = "no-store"
    key_id = body.account.strip().lower()
    limiter = request.app.state.native_auth_limiter
    limiter.check("login_ip:" + _client_ip(request), 20, 600)
    limiter.check("login_acct:" + key_id, 12, 600)
    with request.app.state.community.transaction() as db:
        row = db.execute(
            "SELECT subject, username, email, password_hash FROM native_accounts WHERE username=? OR email=?",
            (key_id, key_id),
        ).fetchone()
        if not row or not verify_password(body.password, row["password_hash"]):
            raise ServiceError("INVALID_CREDENTIALS", "账号或密码错误", 401)
        member_id = _ensure_member(db, row["subject"])
        tokens = _issue_session(db, row["subject"], body.deviceLabel)
    return {
        **tokens,
        "account": {"id": member_id, "username": row["username"], "email": row["email"]},
    }


@router.post("/refresh")
def refresh_session(body: RefreshRequest, request: Request, response: Response):
    _require_enabled(request)
    response.headers["Cache-Control"] = "no-store"
    if not body.refreshToken.startswith("yr1."):
        raise ServiceError("AUTH_INVALID", "刷新令牌无效", 401)
    rhash = _digest(body.refreshToken)
    now_ts = int(time.time())
    reused = False
    expired = False
    with request.app.state.community.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT token_hash, subject, device_label, refresh_expires_at, revoked "
            "FROM native_sessions WHERE refresh_hash=?",
            (rhash,),
        ).fetchone()
        if not row:
            raise ServiceError("AUTH_INVALID", "刷新令牌无效", 401)
        if row["revoked"]:
            # Replay of a rotated refresh token -> commit revocation of all active sessions.
            db.execute("UPDATE native_sessions SET revoked=1 WHERE subject=?", (row["subject"],))
            reused = True
        elif row["refresh_expires_at"] <= now_ts:
            db.execute("UPDATE native_sessions SET revoked=1 WHERE token_hash=?", (row["token_hash"],))
            expired = True
        else:
            db.execute("UPDATE native_sessions SET revoked=1 WHERE token_hash=?", (row["token_hash"],))
            acct = db.execute(
                "SELECT username, email FROM native_accounts WHERE subject=?", (row["subject"],)
            ).fetchone()
            if not acct:
                raise ServiceError("AUTH_INVALID", "账号不存在", 401)
            member_id = _ensure_member(db, row["subject"])
            tokens = _issue_session(db, row["subject"], body.deviceLabel or row["device_label"])
            username, email = acct["username"], acct["email"]
    if reused:
        raise ServiceError("REFRESH_REUSED", "检测到令牌重复使用，已安全撤销全部会话，请重新登录", 401)
    if expired:
        raise ServiceError("AUTH_INVALID", "刷新令牌已过期，请重新登录", 401)
    return {
        **tokens,
        "account": {"id": member_id, "username": username, "email": email},
    }


@router.post("/logout")
def logout(request: Request, response: Response, body: LogoutRequest | None = None):
    _require_enabled(request)
    response.headers["Cache-Control"] = "no-store"
    token = _native_bearer(request)
    subject = verify_native_token(request, token)
    with request.app.state.community.transaction() as db:
        if body and body.all:
            db.execute("UPDATE native_sessions SET revoked=1 WHERE subject=?", (subject,))
        else:
            db.execute("UPDATE native_sessions SET revoked=1 WHERE token_hash=?", (_digest(token),))
    return {"ok": True}


@router.get("/me")
def me(request: Request, response: Response):
    _require_enabled(request)
    response.headers["Cache-Control"] = "private, no-store"
    token = _native_bearer(request)
    subject = verify_native_token(request, token)
    now_ts = int(time.time())
    with request.app.state.community.transaction() as db:
        acct = db.execute(
            "SELECT username, email, created_at, updated_at FROM native_accounts WHERE subject=?",
            (subject,),
        ).fetchone()
        if not acct:
            raise ServiceError("AUTH_INVALID", "账号不存在", 401)
        member_id = _ensure_member(db, subject)
        active_count = db.execute(
            "SELECT count(*) FROM native_sessions WHERE subject=? AND revoked=0 AND refresh_expires_at>?",
            (subject, now_ts),
        ).fetchone()[0]
        has_link = bool(
            request.app.state.settings.android_link
            and db.execute(
                "SELECT 1 FROM android_link WHERE subject=? UNION ALL "
                "SELECT 1 FROM android_binding WHERE subject=? AND code IS NULL",
                (subject, subject),
            ).fetchone()
        )
    return {
        "id": member_id,
        "username": acct["username"],
        "email": acct["email"],
        "createdAt": acct["created_at"],
        "updatedAt": acct["updated_at"],
        "activeSessions": active_count,
        "linkedWechat": has_link,
    }


@router.put("/password")
def change_password(body: PasswordChangeRequest, request: Request, response: Response):
    _require_enabled(request)
    response.headers["Cache-Control"] = "no-store"
    token = _native_bearer(request)
    subject = verify_native_token(request, token)
    _validate_password(body.newPassword)
    now_ts = int(time.time())
    new_hash = hash_password(body.newPassword)
    with request.app.state.community.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT password_hash FROM native_accounts WHERE subject=?", (subject,)).fetchone()
        if not row or not verify_password(body.currentPassword, row["password_hash"]):
            raise ServiceError("INVALID_CREDENTIALS", "当前密码不正确", 401)
        db.execute(
            "UPDATE native_accounts SET password_hash=?, updated_at=? WHERE subject=?",
            (new_hash, now_ts, subject),
        )
        # Revoke all other sessions on password change.
        db.execute(
            "UPDATE native_sessions SET revoked=1 WHERE subject=? AND token_hash!=?",
            (subject, _digest(token)),
        )
    return {"ok": True}


@router.post("/adopt-wechat")
def adopt_wechat(body: AdoptWechatRequest, request: Request, response: Response):
    """Bind an independent username+password credential to an existing WeChat account via an explicit binding grant."""
    _require_enabled(request)
    if not request.app.state.settings.android_link:
        raise ServiceError("LINK_DISABLED", "连接码迁移暂未开启", 503)
    response.headers["Cache-Control"] = "no-store"
    request.app.state.native_auth_limiter.check("adopt:" + _client_ip(request), 10, 600)
    username = _normalize_username(body.username)
    email = _normalize_email(body.email)
    _validate_password(body.password)
    pw_hash = hash_password(body.password)
    now_ts = int(time.time())
    code_hash = _digest(body.code)
    with request.app.state.community.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        link = db.execute(
            "SELECT subject FROM android_binding WHERE code=? AND until>?", (code_hash, now_ts)
        ).fetchone()
        if not link:
            raise ServiceError("INVALID_CODE", "连接码无效或已过期", 401)
        subject = link["subject"]
        if db.execute("SELECT 1 FROM native_accounts WHERE subject=?", (subject,)).fetchone():
            raise ServiceError("ALREADY_BOUND", "该鸟友号已设置独立密码，请直接登录", 409)
        if db.execute("SELECT 1 FROM native_accounts WHERE username=?", (username,)).fetchone():
            raise ServiceError("USERNAME_TAKEN", "该用户名已被注册", 409)
        if email and db.execute("SELECT 1 FROM native_accounts WHERE email=?", (email,)).fetchone():
            raise ServiceError("EMAIL_TAKEN", "该邮箱已被注册", 409)
        db.execute("UPDATE android_binding SET code=NULL, until=NULL WHERE subject=?", (subject,))
        member_id = _ensure_member(db, subject)
        db.execute(
            "INSERT INTO native_accounts VALUES(?,?,?,?,?,?)",
            (subject, username, email, pw_hash, now_ts, now_ts),
        )
        tokens = _issue_session(db, subject, body.deviceLabel)
    return {
        **tokens,
        "migrated": True,
        "account": {"id": member_id, "username": username, "email": email},
    }
