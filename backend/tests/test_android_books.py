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
