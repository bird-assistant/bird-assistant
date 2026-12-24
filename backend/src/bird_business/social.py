import hashlib
import json
import re
import secrets
import sqlite3
from io import BytesIO
from typing import Annotated, Literal

from fastapi import APIRouter, Form, Query, Request, Response, UploadFile
from PIL import Image
from pydantic import AliasChoices, Field, ValidationError

from bird_business.bird_polls import poll_summary
from bird_business.chat_push import cancel_waiting, configured, joined, muted
from bird_business.community import DB, ROOT, Member, conflict, decode_photo, limited, public
from bird_business.community_models import Input
from bird_business.community_store import blocked, identifier, member_card, missing, now, one, relationship
from bird_business.growth import progress, public_progress, quiz
from bird_business.profile_covers import cover_catalogue
from bird_business.showcase import Showcase, read_showcase, save_showcase
from bird_common.errors import ServiceError
from bird_common.mobile_auth import Login, wechat_openid

router = APIRouter(prefix=ROOT, tags=["birders"])


class ReminderSubscription(Login):
    environment: Literal["developer", "trial", "formal"] | None = None
    scope: Literal["conversation", "unmuted_chats"] = "conversation"


class ChatMute(Input):
    muted: bool


def reminder_access(db, owner, kind, target):
    if kind == "group":
        if not joined(db, target, owner):
            raise missing()
    else:
        reachable(db, owner, target)


@router.put("/chat-reminders/{kind}/{target}/mute")
def set_chat_mute(kind: Literal["chat", "group"], target: str, body: ChatMute, database: DB, owner: Member):
    with database.transaction() as db:
        reminder_access(db, owner, kind, target)
        if body.muted:
            db.execute("INSERT OR IGNORE INTO chat_mutes VALUES(?,?,?)", (owner, kind, target))
            cancel_waiting(db, owner, kind, target)
        else:
            db.execute("DELETE FROM chat_mutes WHERE owner=? AND kind=? AND target=?", (owner, kind, target))
        return {"muted": body.muted}


@router.get("/chat-reminders/{kind}/{target}")
def reminder_settings(
    kind: Literal["chat", "group"], target: str, request: Request, database: DB, owner: Member
):
    settings = request.app.state.settings
    with database.transaction() as db:
        reminder_access(db, owner, kind, target)
        active = db.execute(
            "SELECT 1 FROM chat_subscriptions WHERE owner=? AND kind=? AND target=? AND template=?",
            (owner, kind, target, settings.chat_template_id),
        ).fetchone()
        account = db.execute(
            "SELECT credits FROM chat_wechat_permissions WHERE owner=? AND template=?",
            (owner, settings.chat_template_id),
        ).fetchone()
        return {
            "template": settings.chat_template_id if configured(settings) else "",
            "armed": bool(active),
            "muted": muted(db, owner, kind, target),
            "authorized": account is not None,
            "credits": account[0] if account else 0,
        }


@router.put("/chat-reminders/{kind}/{target}")
def subscribe_chat(
    kind: Literal["chat", "group"],
    target: str,
    body: ReminderSubscription,
    request: Request,
    database: DB,
    owner: Member,
):
    settings = request.app.state.settings
    if not configured(settings):
        raise ServiceError("REMINDER_UNAVAILABLE", "微信提醒模板尚未配置", 503)
    openid = wechat_openid(settings, body.code)
    identity = hashlib.sha256(f"wx:{settings.wechat_app_id}:{openid}".encode()).hexdigest()[:32]
    with database.transaction() as db:
        one(db, "SELECT id FROM members WHERE id=? AND subject=?", owner, "mobile:" + identity)
        reminder_access(db, owner, kind, target)
        environment = body.environment or settings.chat_miniprogram_state
        if body.scope == "unmuted_chats":
            row = db.execute(
                "INSERT INTO chat_wechat_permissions VALUES(?,?,?,?,1) ON CONFLICT(owner) DO UPDATE SET "
                "credits=CASE WHEN template=excluded.template THEN credits+1 ELSE 1 END, "
                "template=excluded.template,openid=excluded.openid,environment=excluded.environment "
                "RETURNING credits",
                (owner, openid, settings.chat_template_id, environment),
            ).fetchone()
            return {"authorized": True, "credits": row[0]}
        db.execute(
            "INSERT OR REPLACE INTO chat_subscriptions VALUES(?,?,?,?,?,?)",
            (
                owner,
                kind,
                target,
                openid,
                settings.chat_template_id,
                environment,
            ),
        )
    return {"armed": True}


# Versioned preset IDs only. Existing clients still submit the original six.
AvatarPreset = Literal[
    "owl",
    "finch",
    "leaf",
    "water",
    "mountain",
    "letter",
    "bird-whiteeye",
    "bird-snowtit",
    "bird-kingfisher",
    "bird-sparrow",
    "bird-swallow",
    "bird-owlet",
    "bird-egret",
    "bird-robin",
    "bird-magpie",
    "bird-bluetail",
    "bird-mandarin",
    "bird-barnowl",
    "bird-greattit",
    "bird-duckling",
    "bird-crane",
    "bird-hoopoe",
]


class Profile(Input):
    nickname: str = Field(min_length=1, max_length=24)
    handle: str | None = Field(default=None, validation_alias=AliasChoices("birdNumber", "handle"))
    bio: str = Field(default="", max_length=160)
    avatar: AvatarPreset = "owl"
    avatarMedia: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")
    expectedAvatar: str | None = Field(default=None, max_length=64)
    discoverable: bool = False
    dm: Literal["everyone", "friends"] = "friends"
    bookmarks: Literal["private", "friends", "public"] = "private"


def registered(db, owner):
    if not db.execute("SELECT 1 FROM profiles WHERE member=?", (owner,)).fetchone():
        raise ServiceError("REGISTRATION_REQUIRED", "register a community profile first", 403)


def reachable(db, owner, peer):
    one(db, "SELECT id FROM members WHERE id=?", peer)
    if blocked(db, owner, peer):
        raise missing()


@router.get("/account")
def account(database: DB, owner: Member):
    with database.transaction() as db:
        row = db.execute("SELECT discoverable,dm,bookmarks FROM profiles WHERE member=?", (owner,)).fetchone()
        profile = {**member_card(db, owner), **dict(row), **public_progress(db, owner)} if row else None
        return {
            "id": owner,
            "profile": profile,
            "birdNumber": profile["handle"] if profile else None,
            "avatarSet": "birds-v1",
            "portraitUpload": True,
        }


def ensure_profile(db, owner):
    while not db.execute("SELECT 1 FROM profiles WHERE member=?", (owner,)).fetchone():
        handle = f"bird{secrets.randbelow(100_000_000):08d}"
        db.execute(
            "INSERT INTO profiles VALUES(?,?,?,'owl','',0,'friends','private') ON CONFLICT DO NOTHING",
            (owner, handle, "鸟友 " + handle[-4:]),
        )


@router.put("/account/identity")
def ensure_identity(database: DB, owner: Member):
    with database.transaction() as db:
        ensure_profile(db, owner)
    return account(database, owner)


class QuizSubmission(Input):
    day: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    choice: int = Field(ge=0, le=3, strict=True)


class BadgeSelection(Input):
    labels: list[str] = Field(max_length=3)


@router.get("/me/quiz")
def daily_quiz(database: DB, owner: Member):
    with database.transaction() as db:
        return quiz(db, owner)


@router.post("/me/quiz/prompt")
def claim_prompt(database: DB, owner: Member):
    with database.transaction() as db:
        return quiz(db, owner, prompt=True)


@router.put("/me/quiz")
def answer_quiz(body: QuizSubmission, database: DB, owner: Member):
    with database.transaction() as db:
        return quiz(db, owner, submission=body)


@router.put("/me/badges")
def display_badges(body: BadgeSelection, database: DB, owner: Member):
    with database.transaction() as db:
        if len(set(body.labels)) != len(body.labels) or set(body.labels) - set(progress(db, owner)["badges"]):
            raise ServiceError("INVALID_BADGES", "请选择最多三枚已获得的徽章", 422)
        db.execute("INSERT OR REPLACE INTO bird_badge_pins VALUES(?,?)", (owner, json.dumps(body.labels)))
        return progress(db, owner)


@router.get("/portraits/{token}")
def read_portrait(token: str, database: DB, owner: Member):
    with database.transaction() as db:
        row = one(db, "SELECT member,jpeg FROM member_portraits WHERE token=?", token)
        if blocked(db, owner, row["member"]):
            raise missing()
        return Response(row["jpeg"], media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


def portrait_update(db, owner, body):
    if not body.avatarMedia and "avatar" not in body.model_fields_set:
        return None
    current = one(db, "SELECT avatar FROM profiles WHERE member=?", owner)[0]
    if (body.avatarMedia or body.expectedAvatar is not None) and current != body.expectedAvatar:
        raise ServiceError("AVATAR_CHANGED", "头像已更新，请重新打开个人资料", 409)
    if not body.avatarMedia:
        db.execute("DELETE FROM member_portraits WHERE member=?", (owner,))
        return body.avatar
    if "avatar" in body.model_fields_set:
        raise ServiceError("AVATAR_CONFLICT", "请选择一种头像来源", 422)
    photo = one(db, "SELECT jpeg FROM photos WHERE id=? AND owner=?", body.avatarMedia, owner)[0]
    with Image.open(BytesIO(photo)) as source:
        if source.width != source.height:
            raise ServiceError("AVATAR_SQUARE_REQUIRED", "请先裁切正方形头像", 422)
        image = source.convert("RGB")
        image.thumbnail((512, 512))
        output = BytesIO()
        image.save(output, "JPEG", quality=88, exif=b"")
    # Do not disclose the private upload ID. Changing the picture retires the previous URL.
    token = secrets.token_hex(16)
    db.execute(
        "INSERT INTO member_portraits VALUES(?,?,?) ON CONFLICT(member) DO UPDATE SET "
        "token=excluded.token,jpeg=excluded.jpeg",
        (owner, token, output.getvalue()),
    )
    return "portrait:" + token


@router.put("/account")
def save_account(body: Profile, database: DB, owner: Member):
    with database.transaction() as db:
        ensure_profile(db, owner)
        handle = body.handle
        if handle is not None and not (
            re.fullmatch(r"[A-Za-z][A-Za-z0-9]{2,23}", handle) and re.search(r"[0-9]", handle)
        ):
            existing = one(db, "SELECT handle FROM profiles WHERE member=?", owner)[0]
            if existing != handle:
                raise ServiceError("INVALID_HANDLE", "鸟友号须为 3–24 位英文字母和数字，以字母开头", 422)
        # Preserve the owner's choices on partial profile saves, including older clients.
        # ensure_profile supplies the private defaults for a newly created account.
        supplied = body.model_fields_set
        try:
            db.execute(
                "UPDATE profiles SET handle=coalesce(?,handle),nickname=?,avatar=coalesce(?,avatar),bio=?,"
                "discoverable=coalesce(?,discoverable),dm=coalesce(?,dm),"
                "bookmarks=coalesce(?,bookmarks) WHERE member=?",
                (
                    handle,
                    body.nickname,
                    portrait_update(db, owner, body),
                    body.bio,
                    body.discoverable if "discoverable" in supplied else None,
                    body.dm if "dm" in supplied else None,
                    body.bookmarks if "bookmarks" in supplied else None,
                    owner,
                ),
            )
        except sqlite3.IntegrityError as exc:
            if exc.sqlite_errorcode != sqlite3.SQLITE_CONSTRAINT_UNIQUE:
                raise
            raise ServiceError("HANDLE_TAKEN", "handle already taken", 409) from exc
        return {"id": owner}


@router.get("/members")
def search(database: DB, owner: Member, q: Annotated[str, Query(min_length=1, max_length=64)]):
    with database.transaction() as db:
        registered(db, owner)
        rows = db.execute(
            "SELECT member FROM profiles WHERE discoverable=1 AND member!=? AND "
            "(handle=? OR instr(nickname,?)>0) "
            "AND NOT EXISTS (SELECT 1 FROM blocks b "
            "WHERE (b.owner=? AND b.member=profiles.member) OR (b.member=? AND b.owner=profiles.member)) "
            "ORDER BY (handle=?) DESC,nickname,member LIMIT 40",
            (owner, q.removeprefix("@"), q, owner, owner, q.removeprefix("@")),
        )
        return {"items": [member_card(db, row[0]) for row in rows]}


@router.put("/account/showcase")
def update_showcase(body: Showcase, database: DB, owner: Member):
    with database.transaction() as db:
        registered(db, owner)
        return save_showcase(db, owner, body)


@router.post("/account/showcase/cover", status_code=201)
def upload_cover(
    file: UploadFile,
    layout: Annotated[str, Form(max_length=8192)],
    database: DB,
    owner: Member,
):
    try:
        settings = Showcase.model_validate_json(layout)
    except ValidationError:
        raise ServiceError("INVALID_SHOWCASE", "主页设置无效", 422) from None
    with database.transaction() as db:
        registered(db, owner)
    jpeg, _ = decode_photo(file)
    version = identifier(owner, jpeg)
    with database.transaction() as db:
        db.execute(
            "INSERT INTO profile_covers VALUES(?,?,?) ON CONFLICT(member) DO UPDATE SET "
            "version=excluded.version,jpeg=excluded.jpeg",
            (owner, version, jpeg),
        )
        return save_showcase(db, owner, settings.model_copy(update={"cover": None, "coverPhoto": version}))


@router.get("/members/{peer}/cover/{version}")
def cover_photo(peer: str, version: str, database: DB, owner: Member):
    with database.transaction() as db:
        reachable(db, owner, peer)
        row = one(db, "SELECT jpeg FROM profile_covers WHERE member=? AND version=?", peer, version)
        return Response(row[0], media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


@router.get("/members/{peer}")
def profile(peer: str, database: DB, owner: Member):
    with database.transaction() as db:
        reachable(db, owner, peer)
        status = relationship(db, owner, peer)
        settings = db.execute("SELECT bookmarks,dm FROM profiles WHERE member=?", (peer,)).fetchone()
        scope = settings["bookmarks"] if settings else "private"
        can_view = peer == owner or scope == "public" or (scope == "friends" and status == "friends")
        posts = db.execute(
            "SELECT * FROM publications WHERE owner=? AND channel='post' AND status='approved' "
            "AND json_extract(display,'$.memberId')=? ORDER BY created DESC LIMIT 50",
            (peer, peer),
        )
        saved = (
            db.execute(
                "SELECT p.* FROM reactions r JOIN publications p ON p.id=r.post "
                "WHERE r.owner=? AND r.kind='bookmark' AND p.status='approved' "
                "ORDER BY p.created DESC LIMIT 50",
                (peer,),
            )
            if can_view
            else []
        )
        return {
            "profile": {**member_card(db, peer), **public_progress(db, peer)},
            "showcase": read_showcase(db, peer),
            **({"coverPresets": cover_catalogue()} if peer == owner else {}),
            "relationship": status,
            "registered": bool(settings),
            "canMessage": owner != peer
            and (not settings or settings["dm"] == "everyone" or status == "friends"),
            "posts": [public(row) for row in posts],
            "bookmarks": [public(row) for row in saved],
            "showBookmarks": can_view,
        }


@router.get("/friends")
def friends(database: DB, owner: Member):
    with database.transaction() as db:
        registered(db, owner)
        rows = db.execute(
            "SELECT * FROM friendships WHERE first=? OR second=? ORDER BY created DESC", (owner, owner)
        )
        items = []
        for row in rows:
            peer = row["first"] if row["second"] == owner else row["second"]
            items.append({**member_card(db, peer), "relationship": relationship(db, owner, peer)})
        return {"items": items}


@router.put("/friends/{peer}/{action}")
def change_friend(
    peer: str,
    action: Literal["request", "accept", "decline", "cancel", "remove"],
    database: DB,
    owner: Member,
):
    with database.transaction() as db:
        registered(db, owner)
        reachable(db, owner, peer)
        registered(db, peer)
        if peer == owner:
            raise conflict()
        pair = sorted((owner, peer))
        state = relationship(db, owner, peer)
        if action == "request" and state == "none":
            limited(db, "friendships", "requester", owner, 40)
            db.execute("INSERT INTO friendships VALUES(?,?,?,'pending',?)", (*pair, owner, now()))
        elif action == "accept" and state == "incoming":
            db.execute("UPDATE friendships SET state='friends' WHERE first=? AND second=?", pair)
        elif (action, state) in {("remove", "friends"), ("decline", "incoming"), ("cancel", "outgoing")}:
            db.execute("DELETE FROM friendships WHERE first=? AND second=?", pair)
        elif (action, state) not in {
            ("request", "outgoing"),
            ("accept", "friends"),
            ("remove", "none"),
            ("decline", "none"),
            ("cancel", "none"),
        }:
            raise conflict()
        return {"relationship": relationship(db, owner, peer)}


@router.get("/blocks")
def blocked_list(database: DB, owner: Member):
    with database.transaction() as db:
        return {
            "items": [
                member_card(db, row[0])
                for row in db.execute("SELECT member FROM blocks WHERE owner=?", (owner,))
            ]
        }


@router.get("/activity")
def activity(database: DB, owner: Member):
    with database.transaction() as db:
        rows = db.execute(
            "SELECT r.id,r.post,r.owner,r.body,r.created FROM replies r JOIN publications p ON p.id=r.post "
            "WHERE p.owner=? AND r.owner!=? AND r.status='approved' AND p.status='approved' "
            "AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.owner=? AND b.member=r.owner) OR "
            "(b.member=? AND b.owner=r.owner)) ORDER BY r.created DESC LIMIT 50",
            (owner, owner, owner, owner),
        )
        polls = db.execute(
            "SELECT p.* FROM bird_polls b JOIN publications p ON p.id=b.post "
            "WHERE p.owner=? AND p.status='approved' "
            "AND EXISTS (SELECT 1 FROM bird_votes v WHERE v.post=b.post) "
            "ORDER BY b.updated DESC LIMIT 50",
            (owner,),
        )
        return {
            "items": [{**dict(row), "nickname": member_card(db, row["owner"])["nickname"]} for row in rows],
            "identifications": [
                {"post": post["id"], "title": public(post)["title"], "poll": poll_summary(db, post, owner)}
                for post in polls
            ],
        }


@router.put("/messages/{peer}/read/{message}")
def read_messages(peer: str, message: str, database: DB, owner: Member):
    with database.transaction() as db:
        stamp = one(
            db, "SELECT created FROM messages WHERE id=? AND recipient=? AND sender=?", message, owner, peer
        )[0]
        db.execute(
            "INSERT INTO chat_reads VALUES(?,?,?) ON CONFLICT(owner,peer) "
            "DO UPDATE SET stamp=max(stamp,excluded.stamp)",
            (owner, peer, stamp),
        )
        return {"read": True}
