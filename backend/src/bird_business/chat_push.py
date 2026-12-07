import json
import logging
import time
from datetime import datetime, timedelta, timezone
from threading import Event, Thread
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from bird_business.community_store import blocked

log = logging.getLogger(__name__)


def muted(db, owner, kind, target):
    return bool(
        db.execute(
            "SELECT 1 FROM chat_mutes WHERE owner=? AND kind=? AND target=?", (owner, kind, target)
        ).fetchone()
    )


def cancel_waiting(db, owner, kind, target):
    audience = (owner, kind, target)
    waiting = db.execute(
        "DELETE FROM chat_deliveries WHERE owner=? AND kind=? AND target=? RETURNING *", audience
    ).fetchall()
    for job in waiting:
        if job["attempt"]:
            continue
        if job["pooled"]:
            db.execute(
                "UPDATE chat_wechat_permissions SET credits=credits+1 WHERE owner=? AND template=?",
                (owner, job["template"]),
            )
        else:
            db.execute(
                "INSERT OR IGNORE INTO chat_subscriptions VALUES(?,?,?,?,?,?)",
                (*audience, job["openid"], job["template"], job["environment"]),
            )


def cancel_message(db, message):
    jobs = db.execute("DELETE FROM chat_deliveries WHERE message=? RETURNING *", (message,)).fetchall()
    for job in jobs:
        if job["attempt"]:
            continue
        if job["pooled"]:
            db.execute(
                "UPDATE chat_wechat_permissions SET credits=credits+1 WHERE owner=? AND template=?",
                (job["owner"], job["template"]),
            )
        else:
            db.execute(
                "INSERT OR IGNORE INTO chat_subscriptions VALUES(?,?,?,?,?,?)",
                (
                    job["owner"],
                    job["kind"],
                    job["target"],
                    job["openid"],
                    job["template"],
                    job["environment"],
                ),
            )


def deliverable(db, message):
    if db.execute(
        "SELECT 1 FROM decisions WHERE target=? AND status='report_removed'", (message,)
    ).fetchone():
        return False
    attached = db.execute(
        "SELECT count(*),coalesce(sum(state='active'),0) FROM message_attachments WHERE message=?", (message,)
    ).fetchone()
    return not attached[0] or attached[1] > 0


def enqueue_reminders(db, message, kind, sender, destination):
    target = sender if kind == "chat" else destination
    recipients = (
        [destination]
        if kind == "chat"
        else [
            row[0]
            for row in db.execute(
                "SELECT member FROM group_members WHERE room=? AND state='joined' AND member!=?",
                (destination, sender),
            )
        ]
    )
    for owner in recipients:
        if muted(db, owner, kind, target) or blocked(db, sender, owner):
            continue
        grant = db.execute(
            "DELETE FROM chat_subscriptions WHERE owner=? AND kind=? AND target=? RETURNING *",
            (owner, kind, target),
        ).fetchone()
        pooled = grant is None
        if pooled:
            grant = db.execute(
                "UPDATE chat_wechat_permissions SET credits=credits-1 "
                "WHERE owner=? AND credits>0 RETURNING *",
                (owner,),
            ).fetchone()
        if not grant:
            continue
        db.execute(
            "INSERT INTO chat_deliveries(message,owner,kind,target,sender,openid,template,environment,pooled)"
            " VALUES(?,?,?,?,?,?,?,?,?)",
            (
                message,
                owner,
                kind,
                target,
                sender,
                grant["openid"],
                grant["template"],
                grant["environment"],
                pooled,
            ),
        )


def joined(db, room, member):
    return db.execute(
        "SELECT 1 FROM group_members WHERE room=? AND member=? AND state='joined'", (room, member)
    ).fetchone()


def configured(settings):
    return bool(
        settings.chat_template_id
        and settings.wechat_app_id
        and settings.wechat_app_secret
        and not settings.allow_anonymous
    )


def wechat_request(path, payload):
    request = Request(
        "https://api.weixin.qq.com" + path,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urlopen(request, timeout=5) as response:
        return json.loads(response.read(32768))


class ChatPush:
    def __init__(self, settings, database):
        self.settings = settings
        self.database = database
        self.token = ""
        self.expires = 0
        self.stopping = Event()
        self.thread = Thread(target=self.run, name="wechat-chat-reminders", daemon=True)

    def access_token(self):
        if self.token and self.expires > time.monotonic():
            return self.token
        reply = wechat_request(
            "/cgi-bin/stable_token",
            {
                "grant_type": "client_credential",
                "appid": self.settings.wechat_app_id,
                "secret": self.settings.wechat_app_secret,
            },
        )
        self.token = reply.get("access_token", "")
        if not self.token:
            raise ValueError("token unavailable")
        self.expires = time.monotonic() + int(reply["expires_in"]) - 120
        return self.token

    def deliver_one(self):
        with self.database.transaction() as db:
            stamp = time.time()
            job = db.execute(
                "UPDATE chat_deliveries SET ready=?,attempt=attempt+1 WHERE rowid=("
                "SELECT rowid FROM chat_deliveries WHERE ready<=? ORDER BY rowid LIMIT 1) RETURNING *",
                (stamp + 60, stamp),
            ).fetchone()
            if not job:
                return False
            recipient = (job["message"], job["owner"])
            if (
                not deliverable(db, job["message"])
                or job["template"] != self.settings.chat_template_id
                or muted(db, job["owner"], job["kind"], job["target"])
                or blocked(db, job["owner"], job["sender"])
                or job["kind"] == "group"
                and not joined(db, job["target"], job["owner"])
            ):
                db.execute("DELETE FROM chat_deliveries WHERE message=? AND owner=?", recipient)
                return True
        fields = {
            self.settings.chat_template_text_field: {
                "value": "你收到一条群聊消息" if job["kind"] == "group" else "你收到一条鸟友私信"
            }
        }
        if self.settings.chat_template_time_field:
            fields[self.settings.chat_template_time_field] = {
                "value": datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M")
            }
        payload = {
            "touser": job["openid"],
            "template_id": job["template"],
            "data": fields,
            "miniprogram_state": job["environment"],
            "page": "field/social/index?" + urlencode({"screen": job["kind"], "id": job["target"]}),
        }
        try:
            token = self.access_token()
            with self.database.transaction() as db:
                if (
                    not deliverable(db, job["message"])
                    or muted(db, job["owner"], job["kind"], job["target"])
                    or blocked(db, job["owner"], job["sender"])
                    or job["kind"] == "group"
                    and not joined(db, job["target"], job["owner"])
                    or not db.execute(
                        "SELECT 1 FROM chat_deliveries WHERE message=? AND owner=?", recipient
                    ).fetchone()
                ):
                    return True
            response = wechat_request(
                "/cgi-bin/message/subscribe/send?" + urlencode({"access_token": token}), payload
            )
            code = response.get("errcode", -1)
            if code in {40001, 40014, 42001}:
                self.token = ""
        except (ValueError, OSError):
            code = -1
        retry = code in {-1, 40001, 40014, 42001, 45009} and job["attempt"] < 3
        if code:
            log.warning("WeChat chat reminder delivery code=%s retry=%s", code, retry)
        with self.database.transaction() as db:
            if retry:
                db.execute(
                    "UPDATE chat_deliveries SET ready=? WHERE message=? AND owner=?",
                    (time.time() + 30 * job["attempt"], *recipient),
                )
            else:
                db.execute("DELETE FROM chat_deliveries WHERE message=? AND owner=?", recipient)
        return True

    def run(self):
        while not self.stopping.is_set():
            try:
                if self.deliver_one():
                    continue
            except Exception:
                log.error("Chat reminder queue unavailable")
            self.stopping.wait(2)
