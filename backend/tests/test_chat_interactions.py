import json
from io import BytesIO

import pytest
from PIL import Image
from test_community import ROOT
from test_community import field as field


def conversations(field, kind):
    client, headers, staff, store = field
    ids = [client.get(ROOT + "/me", headers=h).json()["id"] for h in headers]
    if kind == "chat":
        send, history = ROOT + "/messages/" + ids[1], ROOT + "/messages/" + ids[0]
    else:
        with store.transaction() as db:
            db.execute("INSERT INTO bird_groups VALUES('room',?,'Birds','now','room')", (ids[0],))
            for member in ids[:2]:
                db.execute("INSERT INTO group_members VALUES('room',?,'joined',?,'','')", (member, ids[0]))
        history = ROOT + "/groups/room"
        send = history + "/messages"
    return client, headers, staff, store, ids, send, history


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_quotes_are_typed_idempotent_and_confined_to_the_same_readable_conversation(field, kind):
    client, (author, reader, other), _, store, ids, send, history = conversations(field, kind)
    original = client.post(
        send, headers=author, json={"body": "Original words", "reference": "first"}
    ).json()["id"]
    payload = {"body": "My reply", "reference": "reply", "replyTo": original}
    response = client.post(send, headers=author, json=payload)
    assert response.status_code == 201, response.text
    assert client.post(send, headers=author, json=payload).json() == response.json()
    assert (
        client.post(
            send, headers=author, json={k: v for k, v in payload.items() if k != "replyTo"}
        ).status_code
        == 409
    )
    result = client.get(history, headers=reader).json()
    assert result["features"]["messageReplies"] == 1
    assert result["items"][-1]["reply"] == {
        "id": original,
        "available": True,
        "sender": ids[0],
        "nickname": "鸟友 " + ids[0][-6:],
        "body": "Original words",
        "kind": "text",
    }
    foreign = client.post(
        ROOT + "/messages/" + ids[2],
        headers=author,
        json={"body": "Other conversation", "reference": "foreign"},
    ).json()["id"]
    assert (
        client.post(
            send, headers=author, json={**payload, "reference": "wrong", "replyTo": foreign}
        ).status_code
        == 404
    )
    assert client.post(send, headers=other, json={**payload, "reference": "outsider"}).status_code == 404
    with store.transaction() as db:
        assert not db.execute(
            "SELECT 1 FROM chat_replies WHERE message NOT IN "
            "(SELECT id FROM messages UNION SELECT id FROM group_messages)"
        ).fetchone()


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_reactions_replace_withdraw_and_reject_outsiders_blocked_or_pre_join_messages(field, kind):
    client, (author, reader, other), _, store, ids, send, history = conversations(field, kind)
    message = client.post(send, headers=author, json={"body": "A bird", "reference": "first"}).json()["id"]
    route = ROOT + "/chat-messages/" + message + "/reaction"
    for _ in range(2):
        assert client.put(route, headers=reader, json={"emoji": "bird"}).json()["reactions"] == [
            {"emoji": "bird", "count": 1, "mine": True}
        ]
    assert client.put(route, headers=author, json={"emoji": "bird"}).json()["reactions"][0]["count"] == 2
    replacement = client.put(route, headers=reader, json={"emoji": "love"}).json()["reactions"]
    assert replacement == [
        {"emoji": "bird", "count": 1, "mine": False},
        {"emoji": "love", "count": 1, "mine": True},
    ]
    assert client.put(route, headers=reader, json={"emoji": "arbitrary"}).status_code == 422
    assert client.put(route, headers=other, json={"emoji": "bird"}).status_code == 404
    assert client.delete(route, headers=reader).json()["reactions"] == [
        {"emoji": "bird", "count": 1, "mine": False}
    ]
    assert client.delete(route, headers=reader).is_success
    if kind == "group":
        with store.transaction() as db:
            db.execute("UPDATE group_members SET joined='9999' WHERE room='room' AND member=?", (ids[1],))
        assert client.put(route, headers=reader, json={"emoji": "bird"}).status_code == 404
        with store.transaction() as db:
            db.execute("UPDATE group_members SET joined='' WHERE room='room' AND member=?", (ids[1],))
    client.put(ROOT + "/blocks/" + ids[0], headers=reader)
    assert client.put(route, headers=reader, json={"emoji": "bird"}).status_code == 404


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_moderation_removes_quote_and_reaction_data_without_exposing_the_removed_text(field, kind):
    client, (author, reader, _), staff, _, _, send, history = conversations(field, kind)
    original = client.post(
        send, headers=author, json={"body": "Must disappear", "reference": "first"}
    ).json()["id"]
    client.post(send, headers=author, json={"body": "Reply stays", "reference": "reply", "replyTo": original})
    client.post(ROOT + "/reports/" + original, headers=reader, json={"reason": "Please review"})
    assert client.post(
        ROOT + "/moderation/" + original, headers=staff, json={"status": "rejected"}
    ).is_success
    result = client.get(history, headers=reader).json()["items"]
    assert result[-1]["reply"] == {"id": original, "available": False}
    assert "Must disappear" not in json.dumps(result)
    route = ROOT + "/chat-messages/" + original + "/reaction"
    assert client.put(route, headers=reader, json={"emoji": "bird"}).status_code == 404


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_typed_forward_square_thumbnail_rechecks_publication_visibility_and_membership(field, kind):
    client, (author, reader, other), _, store, ids, send, history = conversations(field, kind)
    image = BytesIO()
    Image.new("RGB", (70, 30), "green").save(image, "JPEG")
    with store.transaction() as db:
        db.execute("INSERT INTO photos VALUES('public-photo',?,?,'{}','today')", (ids[2], image.getvalue()))
        db.execute(
            "INSERT INTO publications(id,owner,channel,status,display,species,day,created) "
            "VALUES('map-a',?,'map','approved',?,'','','today')",
            (ids[2], json.dumps({"title": "Discovery by the lake", "media": "public-photo"})),
        )
    sent = client.post(
        send,
        headers=author,
        json={"body": "[发现]", "reference": "forward", "card": {"kind": "publication", "id": "map-a"}},
    )
    assert sent.status_code == 201, sent.text
    message = sent.json()["id"]
    card = client.get(history, headers=reader).json()["items"][0]["card"]
    assert (card["contentType"], card["title"], card["hasPhoto"]) == (
        "discovery",
        "Discovery by the lake",
        True,
    )
    route = ROOT + "/chat-media/" + message + "/thumbnail"
    thumb = client.get(route, headers=reader)
    assert thumb.status_code == 200
    assert Image.open(BytesIO(thumb.content)).size == (256, 256)
    assert "private" in thumb.headers["cache-control"]
    assert client.get(route, headers=other).status_code == 404
    with store.transaction() as db:
        db.execute("UPDATE publications SET status='withdrawn' WHERE id='map-a'")
    assert client.get(route, headers=reader).status_code == 404
    assert client.get(history, headers=reader).json()["items"][0]["card"]["available"] is False


def test_group_disband_cleans_replies_and_reactions(field):
    client, (author, reader, _), _, store, _, send, _ = conversations(field, "group")
    message = client.post(send, headers=author, json={"body": "First", "reference": "first"}).json()["id"]
    client.post(send, headers=author, json={"body": "Reply", "reference": "reply", "replyTo": message})
    client.put(ROOT + "/chat-messages/" + message + "/reaction", headers=reader, json={"emoji": "bird"})
    assert client.put(ROOT + "/groups/room/membership/disband", headers=author).is_success
    with store.transaction() as db:
        assert db.execute("SELECT count(*) FROM chat_replies").fetchone()[0] == 0
        assert db.execute("SELECT count(*) FROM chat_reactions").fetchone()[0] == 0
