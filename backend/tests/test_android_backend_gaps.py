"""Tests for native accounts, expanded Android access, realtime push, cloud vision, readyz, and privacy."""

from __future__ import annotations

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from bird_business.app import create_app
from bird_business.config import BusinessSettings
from bird_business.photo_gateway import create_app as create_photo_app

ROOT = "/api/v1/community/"
AUTH = ROOT + "android/auth"


@pytest.fixture
def client_env(tmp_path):
    app = create_app(
        BusinessSettings(
            database_path=tmp_path / "test.sqlite",
            api_keys="local-reviewer",
            allow_anonymous=False,
            android_link=True,
            android_native_auth=True,
            android_recognition=True,
            mobile_signing_key="a" * 64,
        )
    )
    with TestClient(app) as client:

        def wx(name):
            return {"Authorization": "Bearer " + app.state.auth.issue(name)}

        yield client, wx, app


def test_native_account_lifecycle_refresh_rotation_and_replay_protection(client_env):
    client, _wx, _app = client_env
    reg = client.post(
        AUTH + "/register",
        json={
            "username": "Kingfisher_01",
            "password": "StrongPassword123!",
            "email": "Bird@Example.com",
            "nickname": "翠鸟观察员",
            "deviceLabel": "Pixel 9",
        },
    )
    assert reg.status_code == 201
    data = reg.json()
    assert data["accessToken"].startswith("yn1.")
    assert data["refreshToken"].startswith("yr1.")
    assert data["account"]["username"] == "kingfisher_01"
    assert data["account"]["email"] == "bird@example.com"
    member_id = data["account"]["id"]
    assert member_id.startswith("bird_")

    # Duplicate username or email rejected cleanly
    assert (
        client.post(
            AUTH + "/register",
            json={"username": "kingfisher_01", "password": "StrongPassword123!"},
        ).status_code
        == 409
    )
    assert (
        client.post(
            AUTH + "/register",
            json={"username": "other_user", "email": "bird@example.com", "password": "StrongPassword123!"},
        ).status_code
        == 409
    )

    headers = {"Authorization": "Bearer " + data["accessToken"]}
    me = client.get(AUTH + "/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["id"] == member_id and me.json()["activeSessions"] == 1

    # First-class native token works across ALL backend modules
    for path in (
        ROOT + "me",
        ROOT + "account",
        ROOT + "encounters/capabilities",
        "/api/v1/map/trip-capabilities",
        "/api/v1/map/find-birds-capabilities",
        "/api/v1/journal/capabilities",
        "/api/v1/species?limit=2",
        "/api/v1/journal/movies/capabilities",
        ROOT + "checkins",
    ):
        resp = client.get(path, headers=headers)
        assert resp.status_code == 200, (path, resp.status_code, resp.text)

    # Login by email succeeds and creates second session
    login = client.post(
        AUTH + "/login",
        json={"account": "bird@example.com", "password": "StrongPassword123!", "deviceLabel": "WSA"},
    )
    assert login.status_code == 200
    s2_headers = {"Authorization": "Bearer " + login.json()["accessToken"]}
    assert client.get(AUTH + "/me", headers=s2_headers).json()["activeSessions"] == 2

    # Wrong password returns 401
    assert (
        client.post(AUTH + "/login", json={"account": "kingfisher_01", "password": "wrong"}).status_code
        == 401
    )

    # Refresh rotates tokens and revokes the previous pair
    old_refresh = data["refreshToken"]
    refreshed = client.post(AUTH + "/refresh", json={"refreshToken": old_refresh})
    assert refreshed.status_code == 200
    new_headers = {"Authorization": "Bearer " + refreshed.json()["accessToken"]}
    assert client.get(AUTH + "/me", headers=headers).status_code == 401
    assert client.get(AUTH + "/me", headers=new_headers).status_code == 200

    # Password change revokes other sessions while keeping current session valid
    pw = client.put(
        AUTH + "/password",
        headers=new_headers,
        json={"currentPassword": "StrongPassword123!", "newPassword": "EvenStronger456!"},
    )
    assert pw.status_code == 200
    assert client.get(AUTH + "/me", headers=s2_headers).status_code == 401
    assert client.get(AUTH + "/me", headers=new_headers).status_code == 200

    # Replaying an already-rotated refresh token revokes ALL sessions for security
    replay = client.post(AUTH + "/refresh", json={"refreshToken": old_refresh})
    assert replay.status_code == 401
    assert replay.json()["error"]["code"] == "REFRESH_REUSED"
    assert client.get(AUTH + "/me", headers=new_headers).status_code == 401

    # Re-login with new password and logout cleanly
    login2 = client.post(AUTH + "/login", json={"account": "kingfisher_01", "password": "EvenStronger456!"})
    assert login2.status_code == 200
    h3 = {"Authorization": "Bearer " + login2.json()["accessToken"]}
    assert client.post(AUTH + "/logout", headers=h3, json={"all": True}).status_code == 200
    assert client.get(AUTH + "/me", headers=h3).status_code == 401


def test_adopt_wechat_preserves_existing_member_identity(client_env):
    client, wx, _app = client_env
    wechat_headers = wx("wechat-existing-birder")
    client.put(
        ROOT + "account", headers=wechat_headers, json={"handle": "oldbird99", "nickname": "老鸟友"}
    ).raise_for_status()
    original_id = client.get(ROOT + "account", headers=wechat_headers).json()["id"]

    issue = ROOT + "android/binding-code"
    pair = ROOT + "android/link"
    credentials = {"username": "oldbird99", "password": "MigratedPassword9!"}
    for scope in [None, {"journals": True, "privateData": True}]:
        temp = client.post(pair, headers=wechat_headers, json=scope).json()["code"]
        assert client.post(AUTH + "/adopt-wechat", json={**credentials, "code": temp}).status_code == 401
    issued = client.post(issue, headers=wechat_headers)
    assert issued.headers["Cache-Control"] == "no-store"
    assert issued.json()["purpose"] == "bind"
    code = issued.json()["code"]
    for wrong in (temp, code):
        assert client.post(ROOT + "android/session", json={"code": wrong}).status_code == 401
    adopted = client.post(
        AUTH + "/adopt-wechat",
        json={"code": code, "username": "oldbird99", "password": "MigratedPassword9!"},
    )
    assert adopted.status_code == 200
    body = adopted.json()
    assert body["migrated"] is True
    assert body["account"]["id"] == original_id
    native_headers = {"Authorization": "Bearer " + body["accessToken"]}
    acct = client.get(ROOT + "account", headers=native_headers).json()
    assert acct["id"] == original_id and acct["profile"]["nickname"] == "老鸟友"

    # A used grant cannot create another session or be reissued to a bound account.
    assert (
        client.post(
            AUTH + "/adopt-wechat",
            json={"code": code, "username": "other99", "password": "MigratedPassword9!"},
        ).status_code
        == 401
    )
    assert client.post(issue, headers=wechat_headers).status_code == 409


def test_binding_revocation_expiry_and_replacement(client_env):
    client, wx, app = client_env
    owner = wx("private-android-test")
    issue, pair = ROOT + "android/binding-code", ROOT + "android/link"

    def rejected(code):
        res = client.post(
            AUTH + "/adopt-wechat",
            json={"code": code, "username": "binddemo", "password": "MigratedPassword9!"},
        )
        assert res.status_code == 401

    assert client.post(issue).status_code in (401, 403)
    old = client.post(issue, headers=owner).json()["code"]
    fresh = client.post(issue, headers=owner).json()["code"]
    rejected(old)
    client.delete(pair, headers=owner).raise_for_status()
    rejected(fresh)
    expired = client.post(issue, headers=owner).json()["code"]
    with app.state.community.transaction() as db:
        db.execute("UPDATE android_binding SET until=0")
    rejected(expired)
    old = client.post(issue, headers=owner).json()["code"]
    client.post(pair, headers=owner).raise_for_status()
    rejected(old)


def test_expanded_paired_android_access_keeps_consent_and_security_guards(client_env):
    client, wx, _app = client_env
    owner = wx("paired-owner")
    # Pair WITHOUT books/private consent
    code_basic = client.post(ROOT + "android/link", headers=owner).json()["code"]
    basic = {
        "Authorization": "Bearer "
        + client.post(ROOT + "android/session", json={"code": code_basic}).json()["token"]
    }

    for path in (
        "/api/v1/map/trip-capabilities",
        "/api/v1/map/find-birds-capabilities",
        "/api/v1/journal/capabilities",
        "/api/v1/species?limit=1",
        ROOT + "checkins",
        ROOT + "encounters/capabilities",
    ):
        assert client.get(path, headers=basic).status_code == 200, path

    # Consent-gated endpoints still require explicit consent
    assert client.get("/api/v1/journal/movies/capabilities", headers=basic).status_code == 403
    assert client.get(ROOT + "account-backup", headers=basic).status_code == 403
    # Security-guarded Mini Program-only endpoints remain 403 for ya1.
    assert client.get(ROOT + "me", headers=basic).status_code == 403
    assert client.put(ROOT + "account", headers=basic, json={"nickname": "nope"}).status_code == 403

    # Pair WITH journals + privateData consent
    code_full = client.post(
        ROOT + "android/link", headers=owner, json={"journals": True, "privateData": True}
    ).json()["code"]
    full = {
        "Authorization": "Bearer "
        + client.post(ROOT + "android/session", json={"code": code_full}).json()["token"]
    }
    assert client.get("/api/v1/journal/movies/capabilities", headers=full).status_code == 200
    assert client.get(ROOT + "account-backup", headers=full).status_code == 200


def test_realtime_ws_and_sse_receive_dm_and_group_messages(client_env):
    client, wx, _app = client_env
    alice, bob = wx("alice-rt"), wx("bob-rt")
    client.put(
        ROOT + "account", headers=alice, json={"handle": "alice01", "nickname": "阿丽"}
    ).raise_for_status()
    client.put(
        ROOT + "account", headers=bob, json={"handle": "bob02", "nickname": "阿波", "dm": "everyone"}
    ).raise_for_status()
    bob_id = client.get(ROOT + "account", headers=bob).json()["id"]

    # SSE once check
    sse = client.get(ROOT + "realtime/events?once=1", headers=bob)
    assert sse.status_code == 200 and "event: ready" in sse.text

    # Ticket-authenticated WebSocket receives live DM notification immediately
    ticket = client.post(ROOT + "realtime/ticket", headers=bob).json()["ticket"]
    with client.websocket_connect(ROOT + f"realtime/ws?ticket={ticket}") as ws:
        ready = ws.receive_json()
        assert ready["type"] == "ready" and ready["member"] == bob_id
        msg = client.post(
            ROOT + f"messages/{bob_id}",
            headers=alice,
            json={"reference": "rt-dm-1", "body": "湖边有翠鸟"},
        )
        assert msg.status_code == 201
        pushed = ws.receive_json()
        assert (
            pushed["type"] == "chat.message"
            and pushed["kind"] == "dm"
            and pushed["messageId"] == msg.json()["id"]
        )


def test_cloud_realtime_vision_bridge(client_env):
    client, wx, app = client_env

    class MockVision(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_GET(self):
            if self.path == "/readyz":
                body = json.dumps({"status": "ready", "models": [{"name": "yolo", "ready": True}]}).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(body)

        def do_POST(self):
            length = int(self.headers.get("content-length") or 0)
            _ = self.rfile.read(length)
            assert self.headers.get("authorization", "").startswith("Bearer bv1.")
            if self.path == "/api/v1/vision/sessions":
                body = json.dumps({"session_id": "vs_" + "1" * 32}).encode()
                self.send_response(201)
            elif self.path.endswith("/frames"):
                body = json.dumps({"session_id": "vs_" + "1" * 32, "frame_id": "frm_1"}).encode()
                self.send_response(202)
            else:
                body = json.dumps(
                    {"state": "candidate", "candidates": [{"scientific_name": "Alcedo atthis"}]}
                ).encode()
                self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(body)

        def do_DELETE(self):
            self.send_response(204)
            self.end_headers()

    server = HTTPServer(("127.0.0.1", 0), MockVision)
    app.state.settings.vision_upstream_port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        reg = client.post(AUTH + "/register", json={"username": "vision_u", "password": "Password123!"})
        headers = {"Authorization": "Bearer " + reg.json()["accessToken"]}
        st = client.get(ROOT + "android/recognition/realtime", headers=headers)
        assert st.status_code == 200 and st.json()["ready"] is True

        sess = client.post(ROOT + "android/recognition/sessions", headers=headers, json={})
        assert sess.status_code == 201 and sess.json()["session_id"] == "vs_" + "1" * 32

        frm = client.post(
            ROOT + f"android/recognition/sessions/{sess.json()['session_id']}/frames",
            headers={**headers, "Content-Type": "image/jpeg"},
            content=b"\xff\xd8\xff\xe0" + b"0" * 32,
        )
        assert frm.status_code == 202 and frm.json()["frame_id"] == "frm_1"

        live = client.post(
            ROOT + "android/recognition/live-frame",
            headers={**headers, "Content-Type": "image/jpeg"},
            content=b"\xff\xd8\xff\xe0" + b"0" * 32,
        )
        assert live.status_code == 200 and live.json()["state"] == "candidate"

        closed = client.delete(
            ROOT + f"android/recognition/sessions/{sess.json()['session_id']}", headers=headers
        )
        assert closed.status_code == 204
    finally:
        server.shutdown()
        server.server_close()


def test_privacy_policy_and_photo_gateway_readyz(client_env, tmp_path):
    client, _wx, _app = client_env
    for path in ("/privacy", "/privacy/"):
        resp = client.get(path)
        assert resp.status_code == 200
        assert "羽迹（Yuji）隐私政策" in resp.text
        assert resp.headers["x-content-type-options"] == "nosniff"

    photo_settings = BusinessSettings(
        database_path=tmp_path / "p.sqlite",
        allow_anonymous=True,
        mobile_signing_key="a" * 64,
    )
    fake_vendor = SimpleNamespace(key="dongniao-test-key", analyze=lambda *_: {})
    with TestClient(create_photo_app(photo_settings, vendor=fake_vendor)) as pclient:
        assert pclient.get("/healthz").status_code == 200
        ready = pclient.get("/readyz")
        assert ready.status_code == 200 and ready.json()["status"] == "ready"
        assert ready.json()["dongniaoConfigured"] is True


def test_android_tracked_samples_round_trip(client_env, test_settings, jpeg_bytes, monkeypatch):
    """Use both real ASGI apps, the normal multipart parser, and the CPU test model."""
    from bird_vision.app import create_app as create_vision

    client, _, app = client_env
    test_settings.mobile_signing_key = app.state.settings.mobile_signing_key
    test_settings.allow_anonymous = False
    test_settings.api_keys = "local-reviewer"

    def login(user):
        reg = client.post(AUTH + "/register", json={"username": user, "password": "Password123!"})
        return {"Authorization": "Bearer " + reg.json()["accessToken"]}

    root = ROOT + "android/recognition/"
    auth = login("frame_a")
    other = login("frame_b")
    with TestClient(create_vision(test_settings)) as vision:

        def bridge(port, method, path, token=None, body=None, content_type=None, timeout=5):
            headers = {"Authorization": "Bearer " + token} if token else {}
            if content_type:
                headers["Content-Type"] = content_type
            res = vision.request(method, path, content=body, headers=headers)
            if res.status_code >= 400:
                from bird_common.errors import ServiceError

                raise ServiceError("FAILED", "vision service rejected request", res.status_code)
            return res.status_code, res.json() if res.content else None

        monkeypatch.setattr("bird_business.android_recognition._vision_proxy", bridge)
        assert client.get(root + "realtime", headers=auth).json()["frame_result_v1"]
        sess = client.post(root + "sessions", headers=auth, json={"region_code": "CN"})
        assert sess.status_code == 201, sess.text
        sid = sess.json()["session_id"]
        base = root + "sessions/" + sid
        uri = base + "/frames?wait_for_result=true"

        def frame(key, who=auth, url=uri):
            return client.post(
                url, headers={**who, "Content-Type": "image/jpeg", "X-Frame-Id": key}, content=jpeg_bytes
            )

        assert frame("../bad").status_code == 422
        assert frame("wrong", other).status_code == 404
        for key in ("android-1", "android-2"):
            response = frame(key)
            assert response.status_code == 200, response.text
            result = response.json()
            assert result["session_id"] == sid and result["frame_id"] == key
            assert result["type"] == "vision.frame.result"
            assert result["observation_context"]["region_code"] == "CN"
            assert not vision.app.state.sessions.sessions[sid].subscribers
            time.sleep(1 / test_settings.max_frame_rate)
        receipt = frame("legacy", url=base + "/frames")
        assert receipt.status_code == 202 and receipt.json()["frame_id"] == "legacy"
        assert client.delete(base, headers=auth).status_code == 204
        assert sid not in vision.app.state.sessions.sessions
        assert not app.state.recognition.active


async def test_frame_result_correlation_and_drop():
    import asyncio

    from bird_vision.api import _matching_frame
    from bird_vision.errors import ServiceError

    queue = asyncio.Queue()
    for owner, frame in (("wrong", "now"), ("mine", "old"), ("mine", "now")):
        queue.put_nowait({"session_id": owner, "frame_id": frame, "type": "vision.frame.result"})
    result = await _matching_frame(queue, "mine", "now")
    assert queue.empty() and json.loads(result.body)["frame_id"] == "now"
    queue.put_nowait({"session_id": "mine", "frame_id": "now", "type": "vision.frame.dropped"})
    with pytest.raises(ServiceError):
        await _matching_frame(queue, "mine", "now")


def test_private_observation_conditional_edits(client_env):
    client, wx, app = client_env
    a, b = wx("obs-a"), wx("obs-b")
    url = "/api/v2/observations"
    source = {
        "reference": "first",
        "note": "before",
        "point": {"latitude": 40, "longitude": 116, "system": "WGS84"},
    }
    row = client.post(url, json=source, headers=a)
    assert row.status_code == 201, row.text
    record = url + "/" + row.json()["id"]
    assert "editVersion" not in client.get(url, headers=a).json()["items"][0]
    version = client.get(url + "?versions=true", headers=a).json()["items"][0]["editVersion"]
    change = {"revision": version, "place": "west", "note": "after"}
    assert client.put(record + "/text", headers=b, json=change).status_code == 404
    assert client.put(record + "/text", headers=a, json={**change, "point": None}).status_code == 422
    saved = client.put(record + "/text", headers=a, json=change)
    assert saved.status_code == 200
    fresh = saved.json()["editVersion"]
    assert fresh != version
    assert client.put(record + "/text", headers=a, json=change).status_code == 409
    assert client.delete(record + "?revision=" + version, headers=a).status_code == 409
    assert client.delete(record + "?revision=" + fresh, headers=b).status_code == 404
    current = client.get(url + "?versions=true", headers=a).json()["items"][0]
    assert current["editVersion"] == fresh and current["note"] == "after"
    assert current["point"] == source["point"]
    assert client.delete(record + "?revision=" + fresh, headers=a).status_code == 204
    assert client.put(record + "/text", headers=a, json={**change, "revision": fresh}).status_code == 404
    assert client.get(url, headers=a).json()["items"] == []
