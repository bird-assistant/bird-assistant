"""Optional single-device link. The existing authenticated mini program grants access."""
import hashlib
import re
import secrets
import time

from fastapi import APIRouter, Request, Response

from bird_business.community import DB, Member, preview, publish
from bird_business.community_models import Input, Label, Preview, Submit, Text
from pydantic import BaseModel, Field

from bird_common.auth import Principal
from bird_common.errors import ServiceError
from bird_common.mobile_auth import MobileAuth

ROOT = "/api/v1/community/"
router = APIRouter(prefix=ROOT + "android")
TTL = 3600
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
# Restrict even a leaked Android ticket to the operations shipped by this client.
POST = r"publications/(?:post|map)_[0-9a-f]{32}"
PEER = r"bird_[0-9a-f]{32}"
GROUP = r"groups/group_[0-9a-f]{32}"
REACTION = r"chat-messages/(?:msg|gmsg)_[0-9a-f]{32}/reaction"
REPLY_LIKE = rf"{POST}/replies/reply_[0-9a-f]{{32}}/like"
REPORT = r"reports/(?:msg|gmsg|post)_[0-9a-f]{32}"
ALLOWED = {
    "GET": rf"account|inbox|groups|friends|bookmarks|mine|posts|{POST}|messages/{PEER}|{GROUP}",
    "POST": rf"android/post-preview|android/post|{REPORT}|{POST}/replies|messages/{PEER}|{GROUP}/messages",
    "PUT": rf"{REPLY_LIKE}|{POST}/(?:like|bookmark)|{REACTION}|messages/{PEER}/read/msg_[0-9a-f]{{32}}|{GROUP}/read/gmsg_[0-9a-f]{{32}}",
    "DELETE": rf"{REPLY_LIKE}|{POST}/reactions/(?:like|bookmark)|{REACTION}|android/session",
}


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def enabled(request):
    cfg = request.app.state.settings
    if not cfg.android_link or cfg.allow_anonymous:
        raise ServiceError("LINK_DISABLED", "Android link unavailable", 503)


def install(store):
    with store.transaction() as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS android_link(subject TEXT PRIMARY KEY, "
            "code TEXT UNIQUE, until INTEGER, ticket TEXT UNIQUE, expires INTEGER)"
        )


class AndroidPost(Input):
    title: Label
    body: Text


@router.post("/post-preview")
def android_preview(body: AndroidPost, request: Request, database: DB, owner: Member):
    enabled(request)
    return preview(
        Preview(title=body.title, body=body.body, channels={"post"}, anonymous=True),
        request, database, owner,
    )


@router.post("/post", status_code=201)
def android_post(body: Submit, request: Request, database: DB, owner: Member):
    # A device may submit only anonymous, text-only previews, even if the
    # same owner has pending photo, location or journal previews on WeChat.
    import json
    enabled(request)
    with database.transaction() as db:
        row = db.execute("SELECT payload,sighting FROM previews WHERE id=? AND owner=?",
                         (body.preview, owner)).fetchone()
        value = json.loads(row["payload"]) if row else {}
        item = value.get("post", {})
        if (not row or row["sighting"] or set(value) != {"post"} or item.get("anonymous") is not True
                or not item.get("body") or any(item.get(k) for k in (
                    "media", "book", "gallery", "clip", "clips", "sourceRecord", "speciesTags",
                    "speciesId", "identificationHelp", "displayLocation", "publicBio", "date", "camera",
                ))):
            raise ServiceError("FORBIDDEN", "only anonymous discussion text is supported", 403)
    return publish(body, request, database, owner)


class CommunityAuth(MobileAuth):
    def verify_request(self, request: Request) -> Principal:
        token = self._bearer(request.headers.get("authorization"))
        if not token or not token.startswith("ya1."):
            return super().verify_request(request)
        enabled(request)
        path = request.url.path
        if not path.startswith(ROOT) or not re.fullmatch(
            ALLOWED.get(request.method, r"(?!)"), path[len(ROOT):]
        ):
            raise ServiceError("FORBIDDEN", "outside Android session", 403)
        with request.app.state.community.transaction() as db:
            row = db.execute(
                "SELECT subject FROM android_link WHERE ticket=? AND expires>?",
                (digest(token), int(time.time())),
            ).fetchone()
        if not row:
            raise ServiceError("AUTH_INVALID", "session expired", 401)
        return Principal(row["subject"])


def grantor(request):
    enabled(request)
    if not request.headers.get("authorization", "").lower().startswith("bearer bv1."):
        raise ServiceError("FORBIDDEN", "sign in on the mini program", 403)
    principal = request.app.state.auth.verify_request(request)
    if not principal.subject.startswith("mobile:"):
        raise ServiceError("FORBIDDEN", "mobile account required", 403)
    return principal.subject


class Code(BaseModel):
    code: str = Field(pattern=r"^[A-Z2-9]{12}$")


@router.post("/link")
def issue(request: Request, response: Response):
    subject = grantor(request)
    code = "".join(secrets.choice(ALPHABET) for _ in range(12))
    response.headers["Cache-Control"] = "no-store"
    with request.app.state.community.transaction() as db:
        db.execute(
            "INSERT INTO android_link(subject,code,until) VALUES(?,?,?) "
            "ON CONFLICT(subject) DO UPDATE SET code=excluded.code,until=excluded.until",
            (subject, digest(code), int(time.time()) + 120),
        )
    return {"code": code, "expires_in": 120}


@router.post("/session")
def redeem(body: Code, request: Request, response: Response):
    enabled(request)
    secret = "ya1." + secrets.token_urlsafe(32)
    response.headers["Cache-Control"] = "no-store"
    with request.app.state.community.transaction() as db:
        now = int(time.time())
        changed = db.execute(
            "UPDATE android_link SET code=NULL,until=NULL,ticket=?,expires=? WHERE code=? AND until>?",
            (digest(secret), now + TTL, digest(body.code), now),
        )
        if changed.rowcount != 1:
            raise ServiceError("INVALID_CODE", "link unavailable", 401)
    return {"token": secret, "expires_in": TTL}


@router.delete("/session")
def revoke_device(request: Request):
    enabled(request)
    secret = request.app.state.auth._bearer(request.headers.get("authorization"))
    if not secret or not secret.startswith("ya1."):
        raise ServiceError("AUTH_REQUIRED", "device required", 401)
    with request.app.state.community.transaction() as db:
        db.execute("UPDATE android_link SET ticket=NULL,expires=NULL WHERE ticket=?", (digest(secret),))
    return {"ok": True}


@router.delete("/link")
def revoke_all(request: Request):
    subject = grantor(request)
    with request.app.state.community.transaction() as db:
        db.execute("DELETE FROM android_link WHERE subject=?", (subject,))
    return {"ok": True}
