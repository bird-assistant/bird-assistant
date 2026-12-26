from test_android_link import LINK, ROOT, SESSION, pair
from test_android_link import devices as devices
from test_private_books import BOOK, send, upload


def journal_device(client, grantor):
    code = client.post(LINK, headers=grantor, json={"journals": True}).json()["code"]
    ticket = client.post(SESSION, json={"code": code}).json()["token"]
    return {"Authorization": "Bearer " + ticket}


def test_scope_delivery_and_revocation(devices):
    client, first, second, store = devices
    ids = []
    for i, user in enumerate((first, second)):
        r = client.put(
            ROOT + "account",
            headers=user,
            json={"handle": "birder" + str(i), "nickname": ["水鸟", "湖岸"][i]},
        )
        ids.append(r.json()["id"])
    with store.transaction() as db:
        db.execute("INSERT INTO friendships VALUES(?,?,?,'friends','2026-12-04')", (*sorted(ids), ids[0]))
    old = pair(client, first)
    assert client.get(BOOK + "/owned", headers=old).status_code == 403
    author = journal_device(client, first)
    reader = journal_device(client, second)
    book, result, _ = upload(client, author)
    assert result.status_code == 200, result.text
    assert not result.json()["allowExport"]
    path = BOOK + "/" + book
    assert client.get(path, headers=reader).status_code >= 400
    assert send(client, author, ids[1], book).status_code == 201
    assert client.get(path + "/chunks/0", headers=reader).status_code == 200
    assert client.put(path + "/collection", headers=reader).status_code == 200
    assert client.get(BOOK + "/collected", headers=reader).json()["items"][0]["id"] == book
    assert send(client, reader, ids[0], book, "wrong-sender").status_code == 403
    assert client.get(BOOK + "/web/moderation/queue", headers=author).status_code == 403
    assert (
        client.post(
            ROOT + "android/post-preview",
            headers=author,
            json={"book": book, "body": "手帐", "title": "匿名"},
        ).status_code
        == 422
    )
    assert client.delete(path, headers=author).status_code == 200
    assert client.get(path + "/chunks/0", headers=reader).status_code >= 400
    newer = pair(client, first)
    assert client.get(BOOK + "/owned", headers=newer).status_code == 403
    assert client.get(BOOK + "/owned", headers=author).status_code == 401
    assert (
        client.post(
            ROOT + "android/post-preview",
            headers=newer,
            json={"book": book, "title": "旧版", "body": "手帐", "anonymous": False},
        ).status_code
        == 403
    )


def test_private_data_is_opt_in_and_user_bound(devices):
    from test_journal_sync import finish, stage

    client, first, second, _ = devices
    owner = client.put(
        ROOT + "account", headers=first, json={"handle": "private53", "nickname": "水鸟"}
    ).json()["id"]
    path = ROOT + "android/places"
    sync = ROOT + "journal-sync"
    limited = journal_device(client, first)
    for url in (path, sync):
        assert client.get(url, headers=limited).status_code == 403
    code = client.post(LINK, headers=first, json={"journals": True, "privateData": True}).json()["code"]
    token = client.post(SESSION, json={"code": code}).json()["token"]
    headers = {"Authorization": "Bearer " + token, "X-Sync-Owner": owner}
    body = {"revision": 0, "places": [{"name": "荷塘", "latitude": 40, "longitude": 116}]}
    assert client.put(path, headers={**headers, "X-Sync-Owner": "wrong"}, json=body).status_code in (403, 409)
    assert client.put(path, headers=headers, json=body).json()["revision"] == 1
    assert client.put(path, headers=headers, json=body).status_code == 409
    assert client.get(path, headers=headers).json()["places"] == body["places"]
    staged, _ = stage(client, headers)
    result = finish(client, headers, staged)
    assert result.status_code == 200, result.text
    assert client.get(sync, headers=headers).json()["items"][0]["id"] == staged["id"]
    assert (
        client.get(sync + "/" + result.json()["document"] + "/versions", headers=headers).status_code == 200
    )
    assert client.get(sync + "/uploads/" + staged["id"] + "/chunks/0", headers=headers).status_code == 200
    pair(client, first)
    assert client.get(path, headers=headers).status_code == 401


def test_android_journal_suggestion(devices):
    from pydantic import SecretStr
    from test_writing import brief, picture

    client, owner, _, _ = devices
    url = ROOT + "android/journal/suggestions"
    body = brief(purpose="照片手帐", images=[picture()])
    state = client.app.state
    assert client.post(url, json=body, headers=pair(client, owner)).status_code == 403
    access = journal_device(client, owner)
    assert client.post(url, json=body, headers=access).status_code == 503
    state.settings = state.settings.model_copy(update={"qwen_api_key": SecretStr("fixture")})
    state.writing_upstream = lambda *_: {
        "title": "鸟影",
        "body": "湖畔",
        "design": {
            "style": "nature",
            "variant": 2,
            "lead": "p-1",
            "prints": [{"id": "p-1", "size": 83, "rotation": -3, "anchor": "start"}],
        },
    }
    result = client.post(url, json=body, headers=access)
    assert result.status_code == 200, result.text
    assert result.json()["design"]["prints"][0]["rotation"] == -3
    assert result.headers["cache-control"] == "no-store"
    assert client.post(url, json={**body, "location": "private"}, headers=access).status_code == 422
    assert client.post("/api/v1/journal/suggestions", json=body, headers=access).status_code == 403
