"""Drive the packaged author UI against two real accounts in a disposable local backend.

The test substitutes only the native transport. Pairing, version checks,
gallery storage, moderation, edit visibility and pinning use the FastAPI app.
"""

import os
import secrets
from pathlib import Path
from tempfile import TemporaryDirectory

from bird_business.app import create_app
from bird_business.config import BusinessSettings
from fastapi.testclient import TestClient
from fixtures import assets, handler, mock
from playwright.sync_api import sync_playwright

ROOT = "/api/v1/community/"
BRIDGE = """
Field.social = async (op, json, ticket) => {
    const response = await socialRequest(op, JSON.parse(json));
    receive('account'+ticket, JSON.stringify(response));
};
Field.query = async (key, offset, ticket) => {
    const value = await publicRequest(key, offset);
    receive('net'+ticket, JSON.stringify(value));
};
"""


def exercise(client, app, reviewer):
    def bearer(token):
        return {"Authorization": "Bearer " + token}

    def api(method, path, auth, **kwargs):
        r = client.request(method, ROOT + path, headers=auth, **kwargs)
        r.raise_for_status()
        return r.json()

    def link(user):
        return api("POST", "android/link", user)["code"]

    def android(code):
        return bearer(api("POST", "android/session", {}, json={"code": code})["token"])

    def approve(item, **kwargs):
        return api(
            "POST",
            "moderation/" + item,
            reviewer,
            json={"status": "approved", **kwargs},
        )

    owner = bearer(app.state.auth.issue("writer"))
    api("PUT", "account", owner, json={"handle": "writer01", "nickname": "荷塘听风"})
    peer = android(link(bearer(app.state.auth.issue("reader"))))
    desktop = android(link(owner))
    photo = (assets / "mandarin-water.jpg").read_bytes()
    media = api(
        "POST", "media", desktop, files={"file": ("a.jpg", photo, "image/jpeg")}
    )["id"]
    specs = {"iso": "640", "device": "OM-1", "aperture": "f/5.6"}
    note = "两只鸳鸯在树影下游动。"
    draft = api(
        "POST",
        "android/post-preview",
        desktop,
        json={
            "title": "荷塘西岸",
            "body": note,
            "anonymous": True,
            "manual": [specs],
            "media": [media],
        },
    )
    post = api("POST", "android/post", desktop, json={"preview": draft["id"]})["items"][
        0
    ]["id"]
    approve(post)
    detail = "publications/" + post
    gallery = ROOT + detail + "/photos/0"
    initial = client.get(gallery)
    initial.raise_for_status()
    assert initial.content and initial.headers["cache-control"] == "no-store"
    reply = api(
        "POST",
        detail + "/replies",
        peer,
        json={"body": "今天也看到了", "reference": "peer-note"},
    )["id"]
    approve(reply)
    print("Created, moderated and stored a photo post and a reply")
    phone = {}
    calls = []

    def query(key, offset):
        assert key in ["posts", post] and not offset
        return api(
            "GET", "posts?limit=20&offset=0" if key == "posts" else detail, phone
        )

    def social(op, data):
        if op == "pair":
            phone.update(android(data["code"]))
            return {"result": api("GET", "account", phone)}
        assert phone
        if op in ("account", "mine"):
            return {"result": api("GET", op, phone)}
        assert data["id"] == post, op
        if op == "pinReply":
            assert data["reply"] == reply
            action = "PUT" if data["on"] else "DELETE"
            r = client.request(
                action, ROOT + detail + "/replies/" + reply + "/pin", headers=phone
            )
        elif op == "editPost":
            r = client.get(ROOT + detail + "/edit", headers=phone)
        else:
            assert op == "revisePost", op
            r = client.put(
                ROOT + detail + "/edit",
                headers=phone,
                json={k: v for k, v in data.items() if k != "id"},
            )
        calls.append((op, r.status_code))
        return {"result": r.json()} if r.is_success else {"error": r.status_code}

    with sync_playwright() as engine:
        browser = engine.chromium.launch(
            executable_path=os.environ["CHROME"], args=["--no-sandbox"]
        )
        page = browser.new_page(
            viewport={"width": 360, "height": 720},
            is_mobile=True,
            has_touch=True,
            locale="zh-CN",
        )
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.expose_function("socialRequest", social)
        page.expose_function("publicRequest", query)

        picture_reads = []

        def serve(route):
            path = route.request.url.split("androidplatform.net/", 1)[-1]
            # Main.java strips the WebView's local "api" prefix and passes
            # the remaining /api/v1/... path to the community transport.
            if path.startswith("api/api/v1/community/publications/"):
                res = client.get(path[3:])
                # The public URL is intentionally unavailable during review.
                # Deliver the actual response so the WebView can show its retry UI.
                if res.is_success:
                    picture_reads.append(path[3:])
                route.fulfill(status=res.status_code, body=res.content,
                              content_type=res.headers["content-type"])
            else:
                handler(route)

        page.route("**/*", serve)
        page.add_init_script(mock + ";" + BRIDGE)
        page.goto("https://appassets.androidplatform.net/index.html")

        def click(action):
            page.locator('[data-act="' + action + '"]').first.click()
            assert not errors, errors

        wait = page.wait_for_selector
        wait(".hero")
        click("chat")
        click("connect")
        wait(".feed-entry")
        click("so:inbox")
        page.click('[data-act="so:auth,pair"]');page.fill("#pairCode", link(owner))
        click("so:pair")
        wait("#pairCode", state="detached")
        wait(".feed-entry")
        image = page.locator(".feed-entry .front-photo img").first
        image.evaluate("img => img.decode()")
        assert gallery in picture_reads and image.evaluate("img => img.naturalWidth > 0")
        click("pc:turn")
        wait(".flip-target[aria-pressed=true]")
        assert "OM-1" in page.inner_text(".feed-entry")
        click("pc:turn")
        click("post:0")
        wait(".discussion")
        click("th:pin,0")
        wait('[data-act="th:pin,0"][aria-pressed=true]')
        assert api("GET", detail, peer)["pinnedReply"]["id"] == reply
        assert not api("GET", detail, peer)["canPinReplies"]
        click("th:pin,0")
        wait('[data-act="th:pin,0"][aria-pressed=false]')
        assert api("GET", detail, peer)["pinnedReply"] is None
        print(
            "Connected via a real local code. Author pinned and unpinned, verified by peer"
        )
        click("back")
        click("so:mine")
        click("so:revise,0")
        assert page.input_value("#discussionText") == note
        updated = "芦苇边游过一对鸳鸯。"
        page.fill("#discussionText", updated)
        # A separate client changes the signed name before the edit is saved.
        api(
            "PUT", "account", owner, json={"handle": "writer01", "nickname": "西岸听风"}
        )
        click("so:signature")
        click("so:confirmRevision")
        click("so:saveRevision")
        wait('[data-act="so:reloadRevision"]')
        assert calls[-1] == ("revisePost", 409)
        assert page.input_value("#discussionText") == updated
        click("so:reloadRevision")
        page.wait_for_function(
            "v=>document.querySelector('#discussionText').value===v", arg=note
        )
        page.fill("#discussionText", updated)
        click("so:signature")
        click("so:confirmRevision")
        assert "西岸听风" in page.inner_text(".sheet")
        click("so:saveRevision")
        wait(".pending-label")
        assert calls[-1] == ("revisePost", 200)
        assert not api("GET", "posts", peer)["items"]
        assert client.get(gallery).status_code == 404
        assert client.get(ROOT + detail + "/edit", headers=peer).status_code == 404
        queue = api("GET", "moderation", reviewer)["publications"]
        version = next(row["reviewVersion"] for row in queue if row["id"] == post)
        approve(post, reviewVersion=version)
        visible = api("GET", detail, peer)
        assert visible["body"] == updated and visible["publicName"] == "西岸听风"
        assert visible["gallery"][0]["manualCamera"] == specs
        assert client.get(gallery).content == initial.content
        assert any(row["id"] == reply for row in visible["replies"])
        picture_reads.clear()
        click("so:latest")
        wait(".feed-entry")
        assert updated in page.inner_text(".feed-entry")
        image = page.locator(".feed-entry .front-photo img").first
        image.evaluate("img => img.decode()")
        assert gallery in picture_reads and image.evaluate("img => img.naturalWidth > 0")
        click("pc:turn")
        wait(".flip-target[aria-pressed=true]")
        assert "OM-1" in page.inner_text(".feed-entry")
        assert not errors, errors
        print(
            "Stale attribution blocked. New name confirmed, reapproved and visible to peer with original camera specs"
        )
        browser.close()


with TemporaryDirectory() as root:
    key = secrets.token_hex(32)
    app = create_app(
        BusinessSettings(
            database_path=Path(root) / "test.sqlite",
            api_keys=key,
            allow_anonymous=False,
            android_link=True,
            mobile_signing_key=secrets.token_hex(32),
        )
    )
    with TestClient(app) as client:
        exercise(client, app, {"X-API-Key": key})
