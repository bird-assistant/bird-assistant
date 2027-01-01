"""Optional single-device link. The existing authenticated mini program grants access."""

import hashlib
import json
import re
import secrets
import time
from typing import Literal

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field, StrictBool

from bird_business.community import DB, Member, build_preview, publish
from bird_business.community_models import Camera, GalleryImage, Input, Label, Preview, Submit, Text
from bird_business.community_store import member_card
from bird_business.social import AvatarPreset, registered
from bird_business.writing import suggest
from bird_common.auth import Principal
from bird_common.errors import ServiceError
from bird_common.mobile_auth import MobileAuth

ROOT = "/api/v1/community/"
router = APIRouter(prefix=ROOT + "android")
router.add_api_route("/journal/suggestions", suggest, methods=["POST"])
TTL = 3600
ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
# Restrict even a leaked Android ticket to the operations shipped by this client.
POST = r"publications/(?:post|map)_[0-9a-f]{32}"
PEER = r"bird_[0-9a-f]{32}"
GROUP = r"groups/group_[0-9a-f]{32}"
REACTION = r"chat-messages/(?:msg|gmsg)_[0-9a-f]{32}/reaction"
REPLY_LIKE = rf"{POST}/replies/reply_[0-9a-f]{{32}}/like"
REPORT = r"reports/(?:msg|gmsg|post)_[0-9a-f]{32}"
CHAT_MEDIA = r"media-studio/messages/(?:gmsg|msg)_[0-9a-f]{32}(?:/items/[0-2]/media)?"
PUBLIC_MEDIA = r"media-studio/(?:posts/post|replies/reply)_[0-9a-f]{32}/items/[0-2]/media"
BOOK = r"books/book_[0-9a-f]{32}"
PUBLIC_BOOK = r"book-publications/book_[0-9a-f]{32}"
BACKUP_KEY = r"account-backup(?:/[A-Za-z0-9_-]{1,64}(?:/(?:part/[0-9]{1,4}|complete))?)?"
BOOK_ACCESS = {
    "GET": rf"chat-media/(?:msg|gmsg)_[0-9a-f]{{32}}|books/(?:owned|collected)|book-publications|"
    rf"{BOOK}(?:/web|/chunks/[0-9]{{1,3}})?",
    "POST": rf"android/journal/suggestions|books|{BOOK}/(?:complete|web-pair|web-publication)|{PUBLIC_BOOK}",
    "PUT": rf"{BOOK}/(?:collection|chunks/[0-9]{{1,3}})",
    "DELETE": rf"{BOOK}(?:/collection|/web-sessions|/web-publication)?|{PUBLIC_BOOK}",
}
SYNC_UPLOAD = r"journal-sync/uploads/sync_[0-9a-f]{32}"
PRIVATE_ACCESS = {
    "GET": rf"android/places|{BACKUP_KEY}|journal-sync(?:/syncdoc_[0-9a-f]{{32}}/versions)?|"
    rf"{SYNC_UPLOAD}(?:/chunks/[0-9]{{1,3}})?",
    "POST": rf"{BACKUP_KEY}|journal-sync/uploads|{SYNC_UPLOAD}/complete",
    "PUT": rf"android/places|{BACKUP_KEY}|{SYNC_UPLOAD}/chunks/[0-9]{{1,3}}",
    "DELETE": rf"{BACKUP_KEY}|{SYNC_UPLOAD}",
}
REMINDER = r"chat-reminders/(?:chat|group)/(?:bird|group)_[0-9a-f]{32}"
ALLOWED = {
    "GET": (
        rf"android/recognition/(?:audio|photo|realtime)|encounters/capabilities|realtime/events|realtime/ws|"
        rf"me/quiz|media-studio/capabilities|{CHAT_MEDIA}|{PUBLIC_MEDIA}|{POST}/clip|{POST}/edit|"
        rf"portraits/[0-9a-f]{{32}}|profile-covers/[A-Za-z0-9_.-]+|{GROUP}/avatar/[0-9a-f]{{64}}|"
        rf"account|inbox|groups|friends|blocks|activity|checkins|members(?:/{PEER}(?:/cover/[0-9a-f]{{64}})?)?|"
        rf"{REMINDER}|bookmarks|mine|posts|{POST}|messages/{PEER}|{GROUP}"
    ),
    "POST": (
        rf"android/recognition/(?:audio|photo|live-frame|sessions(?:/vs_[0-9a-f]{{32}}/frames)?)|"
        rf"android/map/(?:viewport|place|district)|realtime/ticket|clips/(?:audio|video)|media|"
        rf"android/post-preview|android/post|{REPORT}|groups|checkins|"
        rf"account/showcase/cover|{POST}/replies|messages/{PEER}|{GROUP}/messages"
    ),
    "PUT": (
        rf"me/quiz|android/appearance|account/showcase|{REPLY_LIKE}|"
        rf"{POST}/(?:like|bookmark|edit|byline|identification/(?:vote|resolve)|replies/reply_[0-9a-f]{{32}}/pin)|"
        rf"{REACTION}|friends/{PEER}/(?:request|accept|decline|remove)|blocks/{PEER}|"
        rf"{GROUP}/(?:name|avatar|invites/{PEER}|membership/(?:accept|decline|leave|remove))|"
        rf"{REMINDER}(?:/mute)?|"
        rf"messages/{PEER}/read/msg_[0-9a-f]{{32}}|{GROUP}/read/gmsg_[0-9a-f]{{32}}"
    ),
    "DELETE": (
        rf"{REPLY_LIKE}|{POST}(?:/(?:reactions/(?:like|bookmark)|identification/vote|replies/reply_[0-9a-f]{{32}}/pin))?|"
        rf"{REACTION}|blocks/{PEER}|android/recognition/sessions/vs_[0-9a-f]{{32}}|android/session"
    ),
}
# Non-/api/v1/community routes explicitly open to paired ya1. devices.
CROSS_ROOT_ALLOWED = {
    "GET": (
        r"/api/v1/map/(?:trip-capabilities|find-birds-capabilities|observations(?:/[A-Za-z0-9_-]{1,80})?)|"
        r"/api/v1/journal/capabilities|"
        r"/api/v1/species(?:/(?:library/recorded|[A-Za-z0-9_.-]{1,80}(?:/(?:guide|places|reference|photo|photos/[A-Za-z0-9_.-]{1,80}))?))?"
    ),
    "POST": (
        r"/api/v1/map/(?:trip-plan|find-birds-context|find-birds|find-birds-place|place-label)|"
        r"/api/v1/journal/(?:edit-suggestions|note-answers|transcriptions)"
    ),
}
MOVIE_BOOK_ACCESS = {
    "GET": r"/api/v1/journal/movies(?:/capabilities|/movie_[0-9a-f]{32}(?:/chunks/[0-9]{1,3})?)?",
    "POST": r"/api/v1/journal/movies",
    "PUT": r"/api/v1/journal/movies/movie_[0-9a-f]{32}/input",
    "DELETE": r"/api/v1/journal/movies/movie_[0-9a-f]{32}",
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

        # A temporary session must never authorize creating permanent credentials.
        db.execute(
            "CREATE TABLE IF NOT EXISTS android_binding("
            "subject TEXT PRIMARY KEY, code TEXT UNIQUE, until INTEGER)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS android_book_access(subject TEXT PRIMARY KEY, code TEXT, ticket TEXT)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS android_private_access("
            "subject TEXT PRIMARY KEY, code TEXT, ticket TEXT)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS android_places("
            "owner TEXT PRIMARY KEY, revision INTEGER, payload TEXT)"
        )
        db.execute(
            "CREATE TABLE IF NOT EXISTS android_previews(id TEXT PRIMARY KEY REFERENCES previews(id) "
            "ON DELETE CASCADE, device TEXT NOT NULL)"
        )


class Place(Input):
    name: str = Field(min_length=1, max_length=45)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class PlaceCopy(Input):
    revision: int = Field(ge=0)
    places: list[Place] = Field(max_length=150)


@router.get("/places")
def saved_places(response: Response, database: DB, owner: Member):
    response.headers["Cache-Control"] = "private, no-store"
    with database.transaction() as db:
        row = db.execute("SELECT revision,payload FROM android_places WHERE owner=?", (owner,)).fetchone()
        return {"revision": row[0], "places": json.loads(row[1])} if row else {"revision": 0, "places": []}


@router.put("/places")
def replace_places(body: PlaceCopy, request: Request, response: Response, database: DB, owner: Member):
    if request.headers.get("X-Sync-Owner") != owner:
        raise ServiceError("SYNC_ACCOUNT_CHANGED", "confirm owner", 409)
    response.headers["Cache-Control"] = "private, no-store"
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT revision FROM android_places WHERE owner=?", (owner,)).fetchone()
        if (row[0] if row else 0) != body.revision:
            raise ServiceError("SYNC_CONFLICT", "refresh the remote copy", 409)
        payload = body.model_dump()["places"]
        db.execute(
            "INSERT OR REPLACE INTO android_places VALUES(?,?,?)",
            (owner, body.revision + 1, json.dumps(payload, ensure_ascii=False)),
        )
        return {"revision": body.revision + 1, "places": payload}


class Appearance(Input):
    expectedAvatar: str = Field(max_length=64)
    expectedFrame: str = Field(max_length=32)
    avatar: AvatarPreset | None = None
    frame: Literal["", "whiteeye", "egret", "robin", "kingfisher", "swallow", "finch"]


@router.put("/appearance")
def appearance(body: Appearance, database: DB, owner: Member):
    # Never overwrite the rest of a profile or retire a custom portrait from a paired device.
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        registered(db, owner)
        current = member_card(db, owner)
        if current["avatar"] != body.expectedAvatar or current["frame"] != body.expectedFrame:
            raise ServiceError("AVATAR_CHANGED", "refresh profile first", 409)
        if body.avatar:
            if current["avatar"].startswith("portrait:"):
                raise ServiceError("CUSTOM_PORTRAIT", "change custom portrait in mini program", 409)
            db.execute("UPDATE profiles SET avatar=? WHERE member=?", (body.avatar, owner))
        if body.frame:
            db.execute("INSERT OR REPLACE INTO profile_frames VALUES(?,?)", (owner, body.frame))
        else:
            db.execute("DELETE FROM profile_frames WHERE member=?", (owner,))
        return member_card(db, owner)


class AndroidPost(Input):
    book: str | None = Field(default=None, pattern=r"^book_[0-9a-f]{32}$")
    title: Label
    body: Text
    media: list[str] = Field(default_factory=list, max_length=9)
    manual: list[Camera] = Field(default_factory=list, max_length=9)
    anonymous: bool = True
    clips: list[str] = Field(default_factory=list, max_length=3)
    media_owner: str | None = None
    clip_consent: bool = False


def device_key(request):
    token = request.app.state.auth._bearer(request.headers.get("authorization"))
    if token and token.startswith("yn1."):
        from bird_business.android_accounts import verify_native_token

        verify_native_token(request, token)
        return digest(token)
    enabled(request)
    if not token or not token.startswith("ya1."):
        raise ServiceError("FORBIDDEN", "paired device required", 403)
    return digest(token)


@router.post("/post-preview")
def android_preview(body: AndroidPost, request: Request, database: DB, owner: Member):
    key = device_key(request)
    if body.book:
        if not getattr(request.state, "android_books", False):
            raise ServiceError("BOOK_CONSENT", "pair again with journal access", 403)
        if body.anonymous or body.media or body.clips:
            raise ServiceError("BOOK_POST", "signed standalone book required", 422)
    if len(set(body.media)) != len(body.media) or not all(
        re.fullmatch("[0-9a-f]{64}", m) for m in body.media
    ):
        raise ServiceError("INVALID_IMAGE", "invalid or duplicate photo", 422)
    if body.manual and len(body.manual) != len(body.media):
        raise ServiceError("INVALID_IMAGE", "one set of settings per photo required", 422)
    if body.clips and (
        not body.clip_consent
        or body.media_owner != owner
        or len(body.clips) + len(body.media) > 3
        or len(set(body.clips)) != len(body.clips)
        or not all(re.fullmatch("clip_[0-9a-f]{32}", key) for key in body.clips)
    ):
        raise ServiceError("INVALID_CLIP", "confirm the account and selected media", 422)
    if not body.anonymous:
        with database.transaction() as db:
            registered(db, owner)
    result = build_preview(
        Preview(
            book=body.book,
            title=body.title,
            body=body.body,
            channels={"post"},
            anonymous=body.anonymous,
            clips=body.clips,
            clip_consent=bool(body.clips),
            media_owner=owner if body.clips else None,
            share_photo=bool(body.media),
            share_camera=False,
            gallery=[
                GalleryImage(media=m, manual_camera=body.manual[i] if body.manual else Camera())
                for i, m in enumerate(body.media)
            ],
        ),
        request,
        database,
        owner,
        manual_only=True,
    )
    with database.transaction() as db:
        db.execute("INSERT INTO android_previews VALUES(?,?)", (result["id"], key))
    return result


@router.post("/post", status_code=201)
def android_post(body: Submit, request: Request, database: DB, owner: Member):
    # Existing WeChat previews (including private locations and books) stay inaccessible.
    key = device_key(request)
    with database.transaction() as db:
        if not db.execute(
            "SELECT 1 FROM previews p JOIN android_previews a ON p.id=a.id "
            "WHERE p.id=? AND p.owner=? AND a.device=?",
            (body.preview, owner, key),
        ).fetchone():
            raise ServiceError("FORBIDDEN", "preview belongs to another session", 403)
    return publish(body, request, database, owner)


class CommunityAuth(MobileAuth):
    def verify_request(self, request: Request) -> Principal:
        token = self._bearer(request.headers.get("authorization"))
        if token and token.startswith("yn1."):
            from bird_business.android_accounts import verify_native_token

            subject = verify_native_token(request, token)
            request.state.android_books = True
            request.state.native_auth = True
            return Principal(subject)
        if not token or not token.startswith("ya1."):
            return super().verify_request(request)
        enabled(request)
        path = request.url.path
        if path.startswith(ROOT):
            rel = path[len(ROOT) :]
            private = bool(re.fullmatch(PRIVATE_ACCESS.get(request.method, r"(?!)"), rel))
            needs_books = bool(re.fullmatch(BOOK_ACCESS.get(request.method, r"(?!)"), rel))
            allowed = private or needs_books or bool(re.fullmatch(ALLOWED.get(request.method, r"(?!)"), rel))
        else:
            private = False
            needs_books = bool(re.fullmatch(MOVIE_BOOK_ACCESS.get(request.method, r"(?!)"), path))
            allowed = needs_books or bool(re.fullmatch(CROSS_ROOT_ALLOWED.get(request.method, r"(?!)"), path))
        if not allowed:
            raise ServiceError("FORBIDDEN", "outside Android session", 403)
        with request.app.state.community.transaction() as db:
            row = db.execute(
                "SELECT subject FROM android_link WHERE ticket=? AND expires>?",
                (digest(token), int(time.time())),
            ).fetchone()
        if not row:
            raise ServiceError("AUTH_INVALID", "session expired", 401)
        with request.app.state.community.transaction() as db:
            if (
                private
                and not db.execute(
                    "SELECT 1 FROM android_private_access WHERE subject=? AND ticket=?",
                    (row["subject"], digest(token)),
                ).fetchone()
            ):
                raise ServiceError("PRIVATE_CONSENT", "pair again with private access", 403)
            request.state.android_books = bool(
                db.execute(
                    "SELECT 1 FROM android_book_access WHERE subject=? AND ticket=?",
                    (row["subject"], digest(token)),
                ).fetchone()
            )
        if needs_books and not request.state.android_books:
            raise ServiceError("BOOK_CONSENT", "pair again with journal access", 403)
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


class LinkOptions(Input):
    journals: Literal[True]
    privateData: StrictBool = False


@router.post("/binding-code")
def binding_code(request: Request, response: Response):
    subject = grantor(request)
    if not request.app.state.settings.android_native_auth:
        raise ServiceError("NATIVE_AUTH_DISABLED", "独立账号登录暂未开启", 503)
    code = "".join(secrets.choice(ALPHABET) for _ in range(12))
    response.headers["Cache-Control"] = "no-store"
    with request.app.state.community.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT 1 FROM native_accounts WHERE subject=?", (subject,)).fetchone():
            raise ServiceError("ALREADY_BOUND", "该鸟友号已设置独立密码，请直接登录", 409)
        db.execute("UPDATE android_link SET code=NULL, until=NULL WHERE subject=?", (subject,))
        db.execute(
            "INSERT INTO android_binding(subject,code,until) VALUES(?,?,?) "
            "ON CONFLICT(subject) DO UPDATE SET code=excluded.code,until=excluded.until",
            (subject, digest(code), int(time.time()) + 120),
        )
    return {"code": code, "expires_in": 120, "purpose": "bind"}


@router.post("/link")
def issue(request: Request, response: Response, options: LinkOptions | None = None):
    subject = grantor(request)
    code = "".join(secrets.choice(ALPHABET) for _ in range(12))
    response.headers["Cache-Control"] = "no-store"
    with request.app.state.community.transaction() as db:
        db.execute("DELETE FROM android_binding WHERE subject=? AND code IS NOT NULL", (subject,))
        db.execute(
            "INSERT INTO android_link(subject,code,until) VALUES(?,?,?) "
            "ON CONFLICT(subject) DO UPDATE SET code=excluded.code,until=excluded.until",
            (subject, digest(code), int(time.time()) + 120),
        )
        db.execute(
            "INSERT INTO android_book_access(subject,code) VALUES(?,?) "
            "ON CONFLICT(subject) DO UPDATE SET code=excluded.code",
            (subject, digest(code) if options else None),
        )
        db.execute(
            "INSERT INTO android_private_access(subject,code) VALUES(?,?) "
            "ON CONFLICT(subject) DO UPDATE SET code=excluded.code",
            (subject, digest(code) if options and options.privateData else None),
        )
    return {"code": code, "expires_in": 120, "purpose": "pair"}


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
        db.execute(
            "UPDATE android_book_access SET ticket=CASE WHEN code=? THEN ? ELSE NULL END,code=NULL "
            "WHERE subject=(SELECT subject FROM android_link WHERE ticket=?)",
            (digest(body.code), digest(secret), digest(secret)),
        )
        db.execute(
            "UPDATE android_private_access SET ticket=CASE WHEN code=? THEN ? ELSE NULL END,code=NULL "
            "WHERE subject=(SELECT subject FROM android_link WHERE ticket=?)",
            (digest(body.code), digest(secret), digest(secret)),
        )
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
        db.execute("DELETE FROM android_binding WHERE subject=? AND code IS NOT NULL", (subject,))
        db.execute("DELETE FROM android_private_access WHERE subject=?", (subject,))
        db.execute("DELETE FROM android_book_access WHERE subject=?", (subject,))
        db.execute("DELETE FROM android_link WHERE subject=?", (subject,))
    return {"ok": True}
