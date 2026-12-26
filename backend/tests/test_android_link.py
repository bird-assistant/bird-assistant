from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from bird_business.app import create_app
from bird_business.config import BusinessSettings

ROOT = "/api/v1/community/"
LINK = ROOT + "android/link"
SESSION = ROOT + "android/session"


@pytest.fixture
def devices(tmp_path):
    app = create_app(BusinessSettings(
        database_path=tmp_path / "test.sqlite", api_keys="local-reviewer",
        allow_anonymous=False, android_link=True, mobile_signing_key="a" * 64,
    ))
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
    client.post(other, headers=partner, json={"reference": "b", "body": "好", "replyTo": msg}).raise_for_status()
    action = ROOT + "chat-messages/" + msg + "/reaction"
    assert client.put(action, headers=partner, json={"emoji": "bird"}).json()["reactions"][0]["mine"]
    thread = client.get(to, headers=device).json()["items"]
    assert thread[1]["reply"]["id"] == msg
    assert thread[0]["reactions"][0]["mine"] is False
    client.delete(action, headers=partner).raise_for_status()
    for name in ["inbox", "groups", "posts", "mine", "bookmarks"]:
        client.get(ROOT + name, headers=device).raise_for_status()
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
    assert client.post(ROOT + "android/post", headers=android, json={"preview": foreign["id"]}).status_code == 403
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
    client.put(ROOT + "account", headers=first, json={"handle": "forest01", "nickname": "林间"}).raise_for_status()
    room = "groups/" + send("groups", {"reference": "local-group", "name": "观鸟"}, first)["id"]
    msg = send(room + "/messages", {"reference": "forward-id", "body": "清晨",
                                    "card": {"kind": "post", "id": post["id"]}})
    assert client.get(ROOT + room, headers=android).json()["items"][0]["card"]["id"] == post["id"]
    client.put(ROOT + room + "/read/" + msg["id"], headers=android).raise_for_status()
    assert client.get(ROOT + room, headers=peer).status_code in (403, 404)


def test_paired_photos_and_appearance(devices):
    from io import BytesIO
    from PIL import Image

    client, first, second, _ = devices
    client.put(ROOT+"account", headers=first, json={"nickname":"湖畔","handle":"lake567"}).raise_for_status()
    device, peer = pair(client, first), pair(client, second)
    profile = client.get(ROOT+"account", headers=device).json()["profile"]
    change = {"expectedAvatar":profile["avatar"],"expectedFrame":profile["frame"],
              "avatar":"bird-egret","frame":"finch"}
    def update(data):
        return client.put(ROOT+"android/appearance", headers=device, json=data)
    assert update(change).json()["frame"] == "finch"
    assert update(change).status_code == 409
    assert client.put(ROOT+"account", headers=device, json={"nickname":"no"}).status_code == 403
    buf = BytesIO()
    Image.new("RGB", (64,64), "teal").save(buf, "JPEG")
    file = client.post(ROOT+"media",headers=device,files={"file":("photo.jpg", buf.getvalue(), "image/jpeg")})
    file.raise_for_status()
    media = file.json()["id"]
    def preview(auth, photos, anonymous=True):
        return client.post(ROOT+"android/post-preview",headers=auth,json={
            "title":"湖畔","body":"一只白鹭","anonymous":anonymous,"media":photos})
    assert preview(peer,[media]).status_code == 404
    assert preview(device,[media,media]).status_code == 422
    staff = {"X-API-Key":"local-reviewer"}
    def publish(draft, auth):
        return client.post(ROOT+"android/post",headers=auth,json={"preview":draft["id"]})
    draft = preview(device,[media],False).json()
    assert draft["display"]["post"]["publicName"] == "湖畔"
    device = pair(client,first)
    assert publish(draft,device).status_code == 403
    post = publish(preview(device,[media],False).json(),device).json()["items"][0]
    path = ROOT+"publications/"+post["id"]
    def approve(record):
        client.post(ROOT+"moderation/"+record,headers=staff,json={"status":"approved"}).raise_for_status()
    approve(post["id"])
    data = client.get(path,headers=peer).json()
    assert data["avatar"] == "bird-egret" and data["frame"] == "finch"
    assert not data["gallery"][0]["camera"] and "media" not in data["gallery"][0]
    assert client.get(data["gallery"][0]["image"]).status_code == 200
    send = {"reference":"photo-only","body":"","media":[media]}
    assert client.post(path+"/replies",headers=peer,json=send).status_code == 404
    reply = client.post(path+"/replies",headers=device,json=send).json()
    assert reply["status"] == "pending"
    assert client.post(path+"/replies",headers=device,json=send).json()["id"] == reply["id"]
    assert not client.get(path,headers=peer).json()["replies"]
    approve(reply["id"])
    item = client.get(path,headers=peer).json()["replies"][0]
    assert item["frame"] == "finch" and client.get(item["gallery"][0]["image"]).status_code == 200
    change.update(expectedAvatar="bird-egret",expectedFrame="finch",avatar="bird-robin",frame="")
    update(change).raise_for_status()
    data = client.get(path,headers=peer).json()
    assert data["avatar"] == data["replies"][0]["avatar"] == "bird-robin"
    assert not data["frame"] and not data["replies"][0]["frame"]
