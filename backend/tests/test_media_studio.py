"""New studio contracts use the real transaction, policy and attachment delivery routes."""

import json

import pytest
from test_mixed_post_clips import photo
from test_post_clips import audio as audio
from test_post_clips import enabled as enabled
from test_post_clips import fake_normalize, upload
from test_post_clips import room as room
from test_private_books import ROOT
from test_public_books import STAFF

from bird_business import post_clips as clips

MEDIA = ROOT + "/media-studio"


def clip_pair(enabled, audio, monkeypatch):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    return [upload(enabled, audio + b"\0" * n).json()["id"] for n in (0, 2)]


def preview(client, author, owner, selected, **changes):
    return client.post(
        ROOT + "/previews",
        headers=author,
        json={
            "clips": selected,
            "media_owner": owner,
            "clip_consent": True,
            "body": "两份声音，逐份核对",
            "channels": ["post"],
            **changes,
        },
    )


def conversation(enabled, kind):
    client, (author, reader, other), ids, db = enabled
    if kind == "chat":
        return ROOT + "/messages/" + ids[1], ROOT + "/messages/" + ids[0]
    with db.transaction() as sql:
        sql.execute("INSERT INTO bird_groups VALUES('room',?,'湖畔群','now','studio-group')", (ids[0],))
        for member in ids[:2]:
            sql.execute("INSERT INTO group_members VALUES('room',?,'joined',?,'','')", (member, ids[0]))
    return ROOT + "/groups/room/messages", ROOT + "/groups/room"


def attachment(client, sender, owner, send, resources, reference="studio-one"):
    body = {
        "body": "核对这些记录",
        "reference": reference,
        "card": {"kind": "media", "owner": owner, "items": resources},
    }
    result = client.post(send, headers=sender, json=body)
    assert result.status_code == 201, result.text
    return result.json()["id"], body


def test_capabilities_and_live_destination_are_account_bound_and_registered(enabled):
    client, (author, reader, _), ids, _ = enabled
    assert client.get(MEDIA + "/capabilities").status_code == 401
    result = client.get(MEDIA + "/capabilities", headers=author).json()
    assert result["maxItems"] == 3 and result["conversationMedia"] and result["replyClips"]
    assert client.get(MEDIA + "/capabilities", headers={**reader, "X-Media-Owner": ids[0]}).status_code == 409
    for kind, target in [("post", ""), ("chat", ids[1])]:
        result = client.get(MEDIA + "/context", headers=author, params={"kind": kind, "target": target})
        assert result.status_code == 200, result.text
        assert result.json()["owner"] == ids[0]
    assert client.get(MEDIA + "/context?kind=group&target=missing", headers=author).status_code == 404
    client.put(ROOT + "/blocks/" + ids[0], headers=reader)
    assert client.get(MEDIA + "/context?kind=chat&target=" + ids[1], headers=author).status_code == 404


def test_multi_clip_post_moderates_all_clips_with_photos_and_current_access(enabled, audio, monkeypatch):
    client, (author, reader, _), ids, _ = enabled
    selected = clip_pair(enabled, audio, monkeypatch)
    image = photo(client, author)
    prepared = preview(client, author, ids[0], selected, gallery=[{"media": image}], share_photo=True)
    assert prepared.status_code == 200, prepared.text
    value = prepared.json()
    assert [v["id"] for v in value["display"]["post"]["clips"]] == selected
    response = client.post(ROOT + "/publications", headers=author, json={"preview": value["id"]})
    post = response.json()["items"][0]["id"]
    manifest = MEDIA + "/posts/" + post
    assert client.get(manifest).status_code == 404
    assert client.delete(ROOT + "/clips/" + selected[1], headers=author).status_code == 409
    assert client.post(ROOT + "/moderation/" + post, headers=STAFF, json={"status": "approved"}).is_success
    public = client.get(ROOT + "/publications/" + post).json()
    assert len(public["clips"]) == 2 and "id" not in public["clips"][0]
    response = client.get(manifest)
    assert "no-store" in response.headers["cache-control"]
    for index, item in enumerate(response.json()["items"]):
        assert item["position"] == index and item["scope"] == "posts"
        result = client.get(item["path"], headers={"Range": "bytes=1-3"})
        assert result.status_code == 206 and result.content == b"lea"
    client.put(ROOT + "/blocks/" + ids[0], headers=reader)
    assert client.get(public["clips"][0]["path"], headers=reader).status_code == 404
    assert client.delete(ROOT + "/publications/" + post, headers=author).is_success
    assert client.get(public["clips"][1]["path"]).status_code == 404
    assert client.delete(ROOT + "/clips/" + selected[1], headers=author).is_success


@pytest.mark.parametrize(
    "change",
    [
        {"clip_consent": False},
        {"media_owner": None},
        {"clips": ["one"] * 2},
        {"clips": ["one", "two", "three", "four"]},
        {"channels": ["map"]},
        {"gallery": [{"media": "photo"}] * 2, "share_photo": True},
    ],
)
def test_multi_clip_contract_rejects_unconsented_duplicate_or_overfull_selection(
    enabled, audio, monkeypatch, change
):
    client, (author, _, _), ids, _ = enabled
    selected = clip_pair(enabled, audio, monkeypatch)
    assert preview(client, author, ids[0], selected, **change).status_code == 422


def test_uploads_and_submission_reject_credential_refresh_to_another_owner(enabled, audio, monkeypatch):
    client, (author, reader, _), ids, _ = enabled
    selected = clip_pair(enabled, audio, monkeypatch)
    assert preview(client, reader, ids[0], selected).status_code == 409
    response = client.post(
        ROOT + "/clips/audio",
        headers={**reader, "X-Media-Owner": ids[0]},
        files={"file": ("sound.wav", audio)},
    )
    assert response.status_code == 409
    from io import BytesIO

    from PIL import Image

    raw = BytesIO()
    Image.new("RGB", (30, 30)).save(raw, "JPEG")
    assert (
        client.post(
            ROOT + "/media",
            headers={**reader, "X-Media-Owner": ids[0]},
            files={"file": ("image.jpg", raw.getvalue())},
        ).status_code
        == 409
    )


def test_reply_clips_remain_private_until_all_media_reviewed_and_idempotent(enabled, audio, monkeypatch):
    client, (author, reader, _), ids, _ = enabled
    selected = clip_pair(enabled, audio, monkeypatch)
    p = client.post(
        ROOT + "/previews", headers=author, json={"body": "请一起讨论", "channels": ["post"]}
    ).json()["id"]
    post = client.post(ROOT + "/publications", headers=author, json={"preview": p}).json()["items"][0]["id"]
    client.post(ROOT + "/moderation/" + post, headers=STAFF, json={"status": "approved"})
    image = photo(client, author)
    body = {
        "reference": "studio-reply",
        "body": "",
        "media": [image],
        "clips": selected,
        "media_owner": ids[0],
        "clip_consent": True,
    }
    path = ROOT + "/publications/" + post + "/replies"
    result = client.post(path, headers=author, json=body)
    assert result.status_code == 201, result.text
    reply = result.json()["id"]
    assert client.post(path, headers=author, json=body).json() == result.json()
    assert (
        client.post(path, headers=author, json={**body, "clips": list(reversed(selected))}).status_code == 409
    )
    manifest = MEDIA + "/replies/" + reply
    assert client.get(manifest).status_code == 404
    assert client.delete(ROOT + "/clips/" + selected[0], headers=author).status_code == 409
    client.post(ROOT + "/moderation/" + reply, headers=STAFF, json={"status": "approved"})
    public = client.get(ROOT + "/publications/" + post, headers=reader).json()
    # Public response must carry descriptors without exposing internal clip identifiers.
    assert public["replies"][0]["clipCount"] == 2
    assert len(public["replies"][0]["clips"]) == 2
    for item in client.get(manifest).json()["items"]:
        assert client.get(item["path"]).content == b"clean-m4a"
    client.delete(ROOT + "/publications/" + post, headers=author)
    assert client.get(manifest).status_code == 404


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_conversation_attachments_bind_owner_and_context_then_withdraw_atomically(
    enabled, audio, monkeypatch, kind
):
    client, (author, reader, other), ids, db = enabled
    send, history = conversation(enabled, kind)
    selected = clip_pair(enabled, audio, monkeypatch)
    resources = [{"kind": "photo", "id": photo(client, author)}, {"kind": "audio", "id": selected[0]}]
    key, body = attachment(client, author, ids[0], send, resources)
    assert client.post(send, headers=author, json=body).json()["id"] == key
    assert client.post(send, headers=reader, json=body).status_code in {403, 404, 409}
    assert (
        client.post(
            send, headers=author, json={**body, "card": {**body["card"], "items": resources[:1]}}
        ).status_code
        == 409
    )
    detailed = MEDIA + "/sent?details=true"
    parts = client.get(detailed, headers=author).json()["items"]
    assert len(parts) == 1 and parts[0]["created"] and parts[0]["id"] == key
    assert parts[0]["kinds"] == ["photo", "audio"] and "path" not in parts[0]
    assert not client.get(detailed, headers=reader).json()["items"]
    assert not client.get(detailed + "&offset=1", headers=author).json()["items"]
    manifest = MEDIA + "/messages/" + key
    assert client.get(manifest).status_code == 404
    assert client.get(manifest, headers=other).status_code == 404
    response = client.get(manifest, headers=reader)
    assert response.status_code == 200, response.text
    assert response.json()["owned"] is False and len(response.json()["items"]) == 2
    media = response.json()["items"][1]["path"]
    assert client.get(media, headers=reader).content == b"clean-m4a"
    assert client.get(media, headers=other).status_code == 404
    assert client.delete(ROOT + "/clips/" + selected[0], headers=author).status_code == 409
    assert client.get(history, headers=reader).json()["items"][-1]["card"]["kind"] == "media"
    assert client.request("DELETE", manifest, headers=reader, json={"owner": ids[0]}).status_code == 409
    assert client.request("DELETE", manifest, headers=reader, json={"owner": ids[1]}).status_code == 404
    if kind == "group":
        with db.transaction() as sql:
            sql.execute("UPDATE group_members SET joined='9999' WHERE room='room' AND member=?", (ids[1],))
        assert client.get(media, headers=reader).status_code == 404
        with db.transaction() as sql:
            sql.execute("DELETE FROM group_members WHERE room='room' AND member=?", (ids[0],))
    else:
        client.put(ROOT + "/blocks/" + ids[0], headers=reader)
        assert client.get(media, headers=author).status_code == 404
    # Sender withdrawal remains possible after losing normal conversation access.
    for _ in range(2):
        result = client.request("DELETE", manifest, headers=author, json={"owner": ids[0]})
        assert result.status_code == 200 and result.json()["available"] is False
    assert client.get(media, headers=reader).status_code == 404
    assert client.delete(ROOT + "/clips/" + selected[0], headers=author).is_success
    assert client.get(MEDIA + "/sent", headers=author).json()["items"][0]["available"] is False
    assert client.get(detailed, headers=author).json()["items"][0]["kinds"] == []


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_foreign_or_invalid_attachment_rolls_back_entire_message(enabled, kind):
    client, (author, reader, _), ids, db = enabled
    send, _ = conversation(enabled, kind)
    resources = [
        {"kind": "photo", "id": photo(client, author)},
        {"kind": "photo", "id": photo(client, reader)},
    ]
    body = {
        "body": "不能引用别人的私有文件",
        "reference": "studio-failure",
        "card": {"kind": "media", "owner": ids[0], "items": resources},
    }
    assert client.post(send, headers=author, json=body).status_code == 404
    with db.transaction() as sql:
        table = "messages" if kind == "chat" else "group_messages"
        assert sql.execute(f"SELECT count(*) FROM {table} WHERE ref='studio-failure'").fetchone()[0] == 0
        assert not sql.execute("SELECT 1 FROM message_attachments").fetchone()


def test_changed_normalized_bytes_cannot_be_approved_or_delivered(enabled, audio, monkeypatch):
    client, (author, reader, _), ids, db = enabled
    selected = clip_pair(enabled, audio, monkeypatch)
    p = preview(client, author, ids[0], selected).json()["id"]
    post = client.post(ROOT + "/publications", headers=author, json={"preview": p}).json()["items"][0]["id"]
    with db.transaction() as sql:
        row = sql.execute("SELECT metadata FROM forum_clips WHERE id=?", (selected[1],)).fetchone()
        meta = json.loads(row[0])
        meta["sha256"] = "a" * 64
        sql.execute("UPDATE forum_clips SET metadata=? WHERE id=?", (json.dumps(meta), selected[1]))
    assert (
        client.post(ROOT + "/moderation/" + post, headers=STAFF, json={"status": "approved"}).status_code
        == 409
    )


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_sender_can_reconcile_exact_request_after_leaving_or_being_blocked(enabled, kind):
    client, (author, reader, _), ids, db = enabled
    send, _ = conversation(enabled, kind)
    key, body = attachment(client, author, ids[0], send, [{"kind": "photo", "id": photo(client, author)}])
    if kind == "group":
        with db.transaction() as sql:
            sql.execute("DELETE FROM group_members WHERE room='room' AND member=?", (ids[0],))
    else:
        client.put(ROOT + "/blocks/" + ids[0], headers=reader)
    payload = {"owner": ids[0], "kind": kind, "target": ids[1] if kind == "chat" else "room", "request": body}
    result = client.post(MEDIA + "/receipts", headers=author, json=payload)
    assert result.json() == {"found": True, "id": key, "status": "sent"}
    assert "no-store" in result.headers["cache-control"]
    assert client.post(MEDIA + "/receipts", headers=reader, json=payload).status_code == 409
    payload["request"] = {**body, "body": "different"}
    assert client.post(MEDIA + "/receipts", headers=author, json=payload).status_code == 409


def test_staff_console_shows_every_pending_post_and_reply_media_with_cookie_auth(enabled, audio, monkeypatch):
    import hashlib

    from test_admin_console import sign_in

    from bird_business.admin_session import AdminSessions

    client, (author, _, _), ids, _ = enabled
    client.base_url = "https://testserver"
    client.app.state.admin_sessions = AdminSessions(hashlib.sha256(b"test-review-password").hexdigest())
    selected = clip_pair(enabled, audio, monkeypatch)
    p = preview(client, author, ids[0], selected).json()["id"]
    post = client.post(ROOT + "/publications", headers=author, json={"preview": p}).json()["items"][0]["id"]
    route = "/admin/media-studio/posts/" + post
    assert client.get(route + "/1").status_code == 401
    cookie = sign_in(client)
    queue = client.get("/admin/queue?tab=post").json()["items"]
    assert len(queue[0]["clips"]) == 2
    for i in range(2):
        assert client.get(route + "/" + str(i)).content == b"clean-m4a"
    assert client.get(route + "/2").status_code == 404
    assert client.post(
        "/admin/actions/pending/" + post, headers=cookie, json={"status": "approved"}
    ).is_success
    image = photo(client, author)
    reply = client.post(
        ROOT + "/publications/" + post + "/replies",
        headers=author,
        json={
            "body": "",
            "reference": "studio-console",
            "media": [image],
            "clips": selected,
            "clip_consent": True,
            "media_owner": ids[0],
        },
    ).json()["id"]
    queue = client.get("/admin/queue?tab=reply").json()["items"]
    assert queue[0]["photoCount"] == 1 and queue[0]["photo"] and len(queue[0]["clips"]) == 2
    assert client.get("/admin/photos/" + reply).headers["content-type"] == "image/jpeg"
    for i in range(2):
        assert client.get("/admin/media-studio/replies/" + reply + "/" + str(i)).content == b"clean-m4a"
    assert client.post(
        "/admin/actions/pending/" + reply, headers=cookie, json={"status": "rejected"}
    ).is_success
    assert client.get("/admin/media-studio/replies/" + reply + "/0").status_code == 404


@pytest.mark.parametrize("race", ["withdraw", "block", "mute", "leave"])
def test_push_rechecks_live_media_and_audience_after_token_wait_without_provider_send(
    enabled, monkeypatch, race
):
    from bird_business import chat_push

    client, (author, _, _), ids, db = enabled
    send, _ = conversation(enabled, "group")
    key, _ = attachment(client, author, ids[0], send, [{"kind": "photo", "id": photo(client, author)}])
    settings = client.app.state.settings
    settings.chat_template_id = "fixture-template"
    with db.transaction() as sql:
        sql.execute(
            "INSERT INTO chat_deliveries(message,owner,kind,target,sender,openid,"
            "template,environment,attempt,ready) "
            "VALUES(?,?, 'group','room',?,'fixture-openid',?,'trial',0,0)",
            (key, ids[1], ids[0], settings.chat_template_id),
        )
    worker = chat_push.ChatPush(settings, db)

    def token():
        with db.transaction() as sql:
            if race == "withdraw":
                sql.execute("UPDATE message_attachments SET state='withdrawn' WHERE message=?", (key,))
            elif race == "block":
                sql.execute("INSERT INTO blocks VALUES(?,?)", (ids[1], ids[0]))
            elif race == "mute":
                sql.execute("INSERT INTO chat_mutes VALUES(?,'group','room')", (ids[1],))
            else:
                sql.execute("DELETE FROM group_members WHERE room='room' AND member=?", (ids[1],))
        return "fixture-token"

    calls = []
    monkeypatch.setattr(worker, "access_token", token)
    monkeypatch.setattr(chat_push, "wechat_request", lambda *args: calls.append(args))
    assert worker.deliver_one()
    assert calls == []


def test_reported_conversation_media_is_removed_and_unused_push_credit_refunded(enabled, audio, monkeypatch):
    client, (author, reader, _), ids, db = enabled
    send, _ = conversation(enabled, "chat")
    selected = clip_pair(enabled, audio, monkeypatch)
    key, _ = attachment(client, author, ids[0], send, [{"kind": "audio", "id": selected[0]}])
    with db.transaction() as sql:
        sql.execute(
            "INSERT INTO chat_wechat_permissions VALUES(?,'test-openid','test-template','trial',0)", (ids[1],)
        )
        sql.execute(
            "INSERT INTO chat_deliveries(message,owner,kind,target,sender,openid,"
            "template,environment,pooled) "
            "VALUES(?,?,'chat',?,?,'test-openid','test-template','trial',1)",
            (key, ids[1], ids[0], ids[0]),
        )
    assert client.post(ROOT + "/reports/" + key, headers=reader, json={"reason": "fixture report"}).is_success
    assert client.post(ROOT + "/moderation/" + key, headers=STAFF, json={"status": "rejected"}).is_success
    assert client.get(MEDIA + "/messages/" + key, headers=reader).status_code == 404
    with db.transaction() as sql:
        assert not sql.execute("SELECT 1 FROM message_attachments WHERE message=?", (key,)).fetchone()
        assert (
            sql.execute("SELECT credits FROM chat_wechat_permissions WHERE owner=?", (ids[1],)).fetchone()[0]
            == 1
        )
    assert client.delete(ROOT + "/clips/" + selected[0], headers=author).is_success


def test_group_disband_releases_attachment_references_without_deleting_owner_original_uploads(
    enabled, audio, monkeypatch
):
    client, (author, _, _), ids, db = enabled
    send, _ = conversation(enabled, "group")
    selected = clip_pair(enabled, audio, monkeypatch)
    key, _ = attachment(client, author, ids[0], send, [{"kind": "audio", "id": selected[0]}])
    assert client.put(ROOT + "/groups/room/membership/disband", headers=author).is_success
    assert client.get(MEDIA + "/messages/" + key, headers=author).status_code == 404
    with db.transaction() as sql:
        assert not sql.execute("SELECT 1 FROM message_attachments WHERE message=?", (key,)).fetchone()
    assert client.get(ROOT + "/clips/" + selected[0] + "/metadata", headers=author).is_success
    assert client.delete(ROOT + "/clips/" + selected[0], headers=author).is_success


def test_report_review_can_open_only_the_reported_message_attachments_while_report_is_live(
    enabled, audio, monkeypatch
):
    import hashlib

    from test_admin_console import sign_in

    from bird_business.admin_session import AdminSessions

    client, (author, reader, _), ids, _ = enabled
    client.base_url = "https://testserver"
    client.app.state.admin_sessions = AdminSessions(hashlib.sha256(b"test-review-password").hexdigest())
    send, _ = conversation(enabled, "chat")
    clip = clip_pair(enabled, audio, monkeypatch)[0]
    key, _ = attachment(
        client,
        author,
        ids[0],
        send,
        [{"kind": "photo", "id": photo(client, author)}, {"kind": "audio", "id": clip}],
    )
    cookie = sign_in(client)
    route = "/admin/media-studio/messages/" + key + "/1"
    assert client.get(route).status_code == 404
    assert client.post(ROOT + "/reports/" + key, headers=reader, json={"reason": "fixture report"}).is_success
    queued = client.get("/admin/queue?tab=reports").json()["items"][0]
    assert queued["photoCount"] == 1 and queued["clips"][0]["position"] == 1
    assert client.get(route).content == b"clean-m4a"
    assert client.get("/admin/photos/" + key).headers["content-type"] == "image/jpeg"
    assert client.post("/admin/actions/report/" + key, headers=cookie, json={"status": "approved"}).is_success
    assert client.get(route).status_code == 404
    assert client.get("/admin/photos/" + key).status_code == 404


@pytest.mark.parametrize("kind", ["chat", "group"])
def test_private_unread_cursor_respects_membership_mute_blocks_reads_and_withdrawal(enabled, kind):
    client, (author, reader, other), ids, db = enabled
    url = ROOT + "/android/unread"
    assert client.get(url).status_code == 401
    send, _ = conversation(enabled, kind)
    key, _ = attachment(client, author, ids[0], send, [{"kind": "photo", "id": photo(client, author)}])
    table = "messages" if kind == "chat" else "group_messages"
    target = ids[0] if kind == "chat" else "room"

    def cursor(headers):
        result = client.get(url, headers=headers)
        assert "no-store" in result.headers["cache-control"]
        return result.json()

    with db.transaction() as sql:
        stamp = sql.execute(f"SELECT created FROM {table} WHERE id=?", (key,)).fetchone()[0]
    assert cursor(reader) == {"latest": stamp}
    assert cursor(author) == cursor(other) == {"latest": ""}
    with db.transaction() as sql:
        sql.execute("INSERT INTO chat_mutes VALUES(?,?,?)", (ids[1], kind, target))
    assert cursor(reader) == {"latest": ""}
    with db.transaction() as sql:
        sql.execute("DELETE FROM chat_mutes")
        sql.execute("INSERT INTO blocks VALUES(?,?)", (ids[0], ids[1]))
    assert cursor(reader) == {"latest": ""}
    with db.transaction() as sql:
        sql.execute("DELETE FROM blocks")
        if kind == "group":
            sql.execute("UPDATE group_members SET state='left' WHERE member=?", (ids[1],))
        else:
            sql.execute("INSERT INTO chat_reads VALUES(?,?,?)", (ids[1], ids[0], stamp))
    assert cursor(reader) == {"latest": ""}
    with db.transaction() as sql:
        sql.execute("UPDATE group_members SET state='joined' WHERE member=?", (ids[1],))
        sql.execute("DELETE FROM chat_reads")
    assert cursor(reader) == {"latest": stamp}
    client.request(
        "DELETE", MEDIA + "/messages/" + key, headers=author, json={"owner": ids[0]}
    ).raise_for_status()
    assert cursor(reader) == {"latest": ""}
