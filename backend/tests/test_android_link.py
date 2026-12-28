from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from test_post_clips import audio as audio

from bird_business.app import create_app
from bird_business.config import BusinessSettings

ROOT = "/api/v1/community/"
LINK = ROOT + "android/link"
SESSION = ROOT + "android/session"


@pytest.fixture
def devices(tmp_path):
    app = create_app(
        BusinessSettings(
            database_path=tmp_path / "test.sqlite",
            api_keys="local-reviewer",
            allow_anonymous=False,
            android_link=True,
            mobile_signing_key="a" * 64,
        )
    )
    with TestClient(app) as client:

        def sign(name):
            return {"Authorization": "Bearer " + app.state.auth.issue(name)}

        yield client, sign("one"), sign("two"), app.state.community


def grant(client, owner):
    issued = client.post(LINK, headers=owner)
    assert issued.status_code == 200
    assert issued.headers["cache-control"] == "no-store"
    return {"code": issued.json()["code"]}


def pair(client, owner):
    res = client.post(SESSION, json=grant(client, owner))
    assert res.status_code == 200
    assert res.headers["cache-control"] == "no-store"
    return {"Authorization": "Bearer " + res.json()["token"]}


def test_pairing_and_chat(devices):
    client, first, second, store = devices
    assert client.post(LINK).status_code == 403
    assert client.post(LINK, headers={"X-API-Key": "local-reviewer"}).status_code == 403
    old = grant(client, first)
    new = grant(client, first)
    assert client.post(SESSION, json=old).status_code == 401
    with ThreadPoolExecutor(max_workers=2) as pool:
        replies = list(pool.map(lambda _: client.post(SESSION, json=new), range(2)))
    assert sorted(r.status_code for r in replies) == [200, 401]
    device = {"Authorization": "Bearer " + next(r.json()["token"] for r in replies if r.status_code == 200)}

    def identity(headers):
        return client.get(ROOT + "account", headers=headers).json()["id"]

    assert identity(device) == identity(first) != identity(second)
    assert client.post(LINK, headers=device).status_code == 403
    assert client.get(ROOT + "me", headers=device).status_code == 403
    to = ROOT + "messages/" + identity(second)
    other = ROOT + "messages/" + identity(first)
    msg = client.post(to, headers=device, json={"reference": "a", "body": "荷塘见"}).json()["id"]
    partner = pair(client, second)
    assert client.get(other, headers=partner).json()["items"][0]["body"] == "荷塘见"
    client.post(
        other, headers=partner, json={"reference": "b", "body": "好", "replyTo": msg}
    ).raise_for_status()
    action = ROOT + "chat-messages/" + msg + "/reaction"
    assert client.put(action, headers=partner, json={"emoji": "bird"}).json()["reactions"][0]["mine"]
    thread = client.get(to, headers=device).json()["items"]
    assert thread[1]["reply"]["id"] == msg
    assert thread[0]["reactions"][0]["mine"] is False
    client.delete(action, headers=partner).raise_for_status()
    for name in ["inbox", "groups", "posts", "mine", "bookmarks", "encounters/capabilities"]:
        client.get(ROOT + name, headers=device).raise_for_status()
    enc = client.get(ROOT + "encounters/capabilities", headers=device).json()
    assert enc["owner"] == identity(device) and enc["maxPhotos"] == 4 and enc["maxAudio"] == 1
    device2 = pair(client, first)
    assert client.get(to, headers=device).status_code == 401
    client.delete(SESSION, headers=device2).raise_for_status()
    assert client.get(to, headers=device2).status_code == 401
    assert client.get(other, headers=partner).status_code == 200
    client.delete(LINK, headers=second).raise_for_status()
    assert client.get(other, headers=partner).status_code == 401


def test_expiry_and_disabled(devices):
    client, owner, _, store = devices
    code = grant(client, owner)
    with store.transaction() as db:
        db.execute("UPDATE android_link SET until=0")
    assert client.post(SESSION, json=code).status_code == 401
    device = pair(client, owner)
    with store.transaction() as db:
        db.execute("UPDATE android_link SET expires=0")
    assert client.get(ROOT + "inbox", headers=device).status_code == 401
    client.app.state.settings.android_link = False
    assert client.post(LINK, headers=owner).status_code == 503
    assert client.post(SESSION, json=code).status_code == 503


def test_forum_and_group_from_android(devices):
    client, first, second, _ = devices
    android = pair(client, first)
    peer = pair(client, second)

    def send(path, data, auth=android):
        result = client.post(ROOT + path, headers=auth, json=data)
        result.raise_for_status()
        return result.json()

    assert client.post(ROOT + "publications", headers=android, json={"preview": "x"}).status_code == 403
    foreign = send("previews", {"channels": ["post"], "body": "私下预览", "anonymous": False}, first)
    rejected = client.post(ROOT + "android/post", headers=android, json={"preview": foreign["id"]})
    assert rejected.status_code == 403
    draft = send("android/post-preview", {"title": "清晨", "body": "一起看鸟"})
    assert draft["display"]["post"]["anonymous"]
    assert client.post(ROOT + "android/post", headers=peer, json={"preview": draft["id"]}).status_code == 403
    post = send("android/post", {"preview": draft["id"]})["items"][0]
    assert post["status"] == "pending"
    assert send("android/post", {"preview": draft["id"]})["items"][0]["id"] == post["id"]
    staff = {"X-API-Key": "local-reviewer"}
    send("moderation/" + post["id"], {"status": "approved"}, staff)
    path = ROOT + "publications/" + post["id"]
    for action in ("bookmark", "like"):
        assert action in client.put(path + "/" + action, headers=peer).json()["reactions"]
        assert action not in client.delete(path + "/reactions/" + action, headers=peer).json()["reactions"]
    reply = send("publications/" + post["id"] + "/replies", {"body": "好呀", "reference": "test-ref"}, peer)
    send("moderation/" + reply["id"], {"status": "approved"}, staff)
    like = path + "/replies/" + reply["id"] + "/like"
    assert client.put(like, headers=android).json()["liked"]
    assert not client.delete(like, headers=android).json()["liked"]
    send("reports/" + post["id"], {"reason": "检查"}, peer)
    client.put(
        ROOT + "account", headers=first, json={"handle": "forest01", "nickname": "林间"}
    ).raise_for_status()
    room = "groups/" + send("groups", {"reference": "local-group", "name": "观鸟"}, first)["id"]
    msg = send(
        room + "/messages",
        {"reference": "forward-id", "body": "清晨", "card": {"kind": "post", "id": post["id"]}},
    )
    assert client.get(ROOT + room, headers=android).json()["items"][0]["card"]["id"] == post["id"]
    client.put(ROOT + room + "/read/" + msg["id"], headers=android).raise_for_status()
    assert client.get(ROOT + room, headers=peer).status_code in (403, 404)


def test_paired_photos_and_appearance(devices):
    from io import BytesIO

    from PIL import Image

    client, first, second, _ = devices
    client.put(
        ROOT + "account", headers=first, json={"nickname": "湖畔", "handle": "lake567"}
    ).raise_for_status()
    device, peer = pair(client, first), pair(client, second)
    profile = client.get(ROOT + "account", headers=device).json()["profile"]
    change = {
        "expectedAvatar": profile["avatar"],
        "expectedFrame": profile["frame"],
        "avatar": "bird-egret",
        "frame": "finch",
    }

    def update(data):
        return client.put(ROOT + "android/appearance", headers=device, json=data)

    assert update(change).json()["frame"] == "finch"
    assert update(change).status_code == 409
    assert client.put(ROOT + "account", headers=device, json={"nickname": "no"}).status_code == 403
    buf = BytesIO()
    Image.new("RGB", (64, 64), "teal").save(buf, "JPEG")
    file = client.post(
        ROOT + "media", headers=device, files={"file": ("photo.jpg", buf.getvalue(), "image/jpeg")}
    )
    file.raise_for_status()
    media = file.json()["id"]

    def preview(auth, photos, anonymous=True, manual=None):
        return client.post(
            ROOT + "android/post-preview",
            headers=auth,
            json={
                "title": "湖畔",
                "body": "一只白鹭",
                "anonymous": anonymous,
                "media": photos,
                "manual": manual or [],
            },
        )

    assert preview(peer, [media]).status_code == 404
    assert preview(device, [media, media]).status_code == 422
    staff = {"X-API-Key": "local-reviewer"}

    def publish(draft, auth):
        return client.post(ROOT + "android/post", headers=auth, json={"preview": draft["id"]})

    draft = preview(device, [media], False).json()
    assert draft["display"]["post"]["publicName"] == "湖畔"
    device = pair(client, first)
    assert publish(draft, device).status_code == 403
    assert preview(device, [media], False, [{"gps": "hidden"}]).status_code == 422
    assert preview(device, [media], False, [{}, {}]).status_code == 422
    specs = {"device": "OM-1", "aperture": "f/5.6", "iso": "640"}
    draft = preview(device, [media], False, [specs]).json()
    assert draft["display"]["post"]["gallery"][0]["manualCamera"] == specs
    post = publish(draft, device).json()["items"][0]
    path = ROOT + "publications/" + post["id"]

    def approve(record):
        client.post(
            ROOT + "moderation/" + record, headers=staff, json={"status": "approved"}
        ).raise_for_status()

    approve(post["id"])
    data = client.get(path, headers=peer).json()
    assert data["avatar"] == "bird-egret" and data["frame"] == "finch"
    assert data["gallery"][0]["manualCamera"] == specs
    assert not data["gallery"][0]["camera"] and "media" not in data["gallery"][0]
    assert client.get(data["gallery"][0]["image"]).status_code == 200
    send = {"reference": "photo-only", "body": "", "media": [media]}
    assert client.post(path + "/replies", headers=peer, json=send).status_code == 404
    reply = client.post(path + "/replies", headers=device, json=send).json()
    assert reply["status"] == "pending"
    assert client.post(path + "/replies", headers=device, json=send).json()["id"] == reply["id"]
    assert not client.get(path, headers=peer).json()["replies"]
    approve(reply["id"])
    item = client.get(path, headers=peer).json()["replies"][0]
    assert item["frame"] == "finch" and client.get(item["gallery"][0]["image"]).status_code == 200
    change.update(expectedAvatar="bird-egret", expectedFrame="finch", avatar="bird-robin", frame="")
    update(change).raise_for_status()
    data = client.get(path, headers=peer).json()
    assert data["avatar"] == data["replies"][0]["avatar"] == "bird-robin"
    assert not data["frame"] and not data["replies"][0]["frame"]


def test_paired_audio_preview_reply_and_chat(devices, audio):
    from bird_business.post_clips import enabled

    client, first, second, _ = devices
    author, peer = pair(client, first), pair(client, second)
    client.put(
        ROOT + "account", headers=first, json={"handle": "bird1234", "nickname": "南枝"}
    ).raise_for_status()
    client.put(
        ROOT + "account", headers=second, json={"handle": "bird5678", "nickname": "林间", "dm": "everyone"}
    ).raise_for_status()
    me, other = [client.get(ROOT + "account", headers=x).json()["id"] for x in (author, peer)]

    def capabilities():
        return client.get(ROOT + "media-studio/capabilities", headers=author).json()

    assert not capabilities()["clipsEnabled"]
    client.app.state.settings.post_clips_enabled = True
    if not enabled(client.app.state.settings):
        pytest.skip("ffmpeg audio encoder unavailable")
    assert capabilities()["clipsEnabled"] and capabilities()["owner"] == me
    media = client.post(ROOT + "clips/audio", headers=author, files={"file": ("a.wav", audio, "audio/wav")})
    media.raise_for_status()
    key = media.json()["id"]
    args = {"body": "听听湖边的声音", "title": "湖边", "clips": [key], "media_owner": me}
    assert client.post(ROOT + "android/post-preview", headers=author, json=args).status_code == 422
    args["clip_consent"] = True
    assert client.post(ROOT + "android/post-preview", headers=peer, json=args).status_code == 422
    preview = client.post(ROOT + "android/post-preview", headers=author, json=args)
    preview.raise_for_status()
    result = client.post(ROOT + "android/post", headers=author, json={"preview": preview.json()["id"]})
    result.raise_for_status()
    post = result.json()["items"][0]["id"]
    path = ROOT + "publications/" + post

    def approve(record):
        client.post(
            ROOT + "moderation/" + record,
            headers={"X-API-Key": "local-reviewer"},
            json={"status": "approved"},
        ).raise_for_status()

    approve(post)
    item = client.get(path, headers=peer).json()["clips"][0]
    assert client.get(item["path"], headers=peer).status_code == 200
    args.pop("title")
    args.update(reference="sound-reply", body="")
    reply = client.post(path + "/replies", headers=author, json=args)
    reply.raise_for_status()
    approve(reply.json()["id"])
    item = client.get(path, headers=peer).json()["replies"][0]["clips"][0]
    assert client.get(item["path"], headers=peer).status_code == 200
    msg = client.post(
        ROOT + "messages/" + other,
        headers=author,
        json={
            "body": "听听",
            "reference": "sound-direct",
            "card": {"kind": "media", "owner": me, "items": [{"kind": "audio", "id": key}]},
        },
    )
    msg.raise_for_status()
    path = ROOT + "media-studio/messages/" + msg.json()["id"]
    media = client.get(path, headers=peer).json()["items"][0]
    assert client.get(media["path"], headers=peer).status_code == 200
    assert client.get(media["path"]).status_code != 200


def test_daily_quiz_is_shared_with_original_member(devices):
    client, first, second, _ = devices
    reply = client.post(SESSION, json=grant(client, first))
    device = {"Authorization": "Bearer " + reply.json()["token"]}
    path = ROOT + "me/quiz"
    question = client.get(path, headers=device).json()
    assert question["choice"] is None and "answer" not in question
    result = client.put(path, headers=device, json={"day": question["day"], "choice": 2}).json()
    assert result["choice"] == 2 and result["explanation"]
    assert client.get(path, headers=first).json()["choice"] == 2
    assert client.get(path, headers=second).json()["choice"] is None
    assert client.put(path, headers=device, json={"day": question["day"], "choice": 0}).json()["choice"] == 2
    assert client.put(path, headers=device, json={"day": "2020-01-01", "choice": 0}).status_code == 409
    assert client.put(ROOT + "me/badges", headers=device, json={"labels": []}).status_code == 403
    assert client.post(path + "/prompt", headers=device).status_code == 403


def test_paired_author_can_edit_and_pin_only_their_own_post(devices):
    client, first, second, _ = devices
    author, peer = pair(client, first), pair(client, second)
    staff = {"X-API-Key": "local-reviewer"}
    client.put(
        ROOT + "account", headers=first, json={"handle": "writer01", "nickname": "湖畔"}
    ).raise_for_status()

    def send(path, data, auth=author):
        response = client.post(ROOT + path, headers=auth, json=data)
        response.raise_for_status()
        return response.json()

    draft = send("android/post-preview", {"title": "清晨", "body": "鸟鸣"})
    post = send("android/post", {"preview": draft["id"]})["items"][0]["id"]
    path = "publications/" + post
    edit = ROOT + path + "/edit"
    pending = client.get(edit, headers=author).json()
    assert pending["status"] == "pending"
    assert client.get(edit, headers=peer).status_code == 404
    assert client.get(edit.replace("post_", "map_"), headers=author).status_code == 404
    assert client.delete(edit, headers=author).status_code == 405
    send("moderation/" + post, {"status": "approved"}, staff)
    reply = send(path + "/replies", {"body": "听到了", "reference": "pin-test"}, peer)["id"]
    send("moderation/" + reply, {"status": "approved"}, staff)
    pin = ROOT + path + "/replies/" + reply + "/pin"
    assert client.put(pin, headers=peer).status_code == 403
    assert client.put(pin, headers=author).json()["pinnedReply"]["id"] == reply
    assert client.delete(pin, headers=peer).status_code == 403
    assert client.delete(pin, headers=author).json()["pinnedReply"] is None
    change = dict(title="晨雾", body="听见一声鸟鸣", anonymous=False, version=pending["version"])
    assert client.put(edit, headers=author, json=change).status_code == 409
    change["version"] = client.get(edit, headers=author).json()["version"]
    assert client.put(edit, headers=author, json=change).status_code == 422
    change["confirm_attribution"] = True
    assert client.put(edit, headers=peer, json=change).status_code == 404
    assert client.put(edit, headers=author, json=change).json()["status"] == "pending"
    assert client.put(edit, headers=author, json=change).status_code == 409
    queue = client.get(ROOT + "moderation", headers=staff).json()["publications"]
    version = next(row["reviewVersion"] for row in queue if row["id"] == post)
    send("moderation/" + post, {"status": "approved", "reviewVersion": version}, staff)
    current = client.get(edit, headers=author).json()
    assert current["publishedName"] == "湖畔" and current["body"] == change["body"]
    change.update(version=current["version"], anonymous=True, confirm_attribution=False)
    assert client.put(edit, headers=author, json=change).json()["status"] == "approved"
    assert client.get(edit, headers=author).json()["anonymous"]
