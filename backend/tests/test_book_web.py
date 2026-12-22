from __future__ import annotations

import json
from contextlib import closing

import pytest
import test_private_books as private
import test_public_books as public
from fastapi.testclient import TestClient

from bird_business import book_web_access as access
from bird_business import book_web_model

room = private.room
BOOK = private.BOOK
ORIGIN = {"Origin": "http://testserver"}


def rich_document(value):
    element = {
        "id": "photo",
        "type": "photo",
        "src": "bird-readonly:media-0",
        "x": 50,
        "y": 180,
        "w": 400,
        "h": 260,
        "rotation": -3,
        "color": "#285b49",
    }
    page = {
        "id": "page-one",
        "background": "#faf8ed",
        "paper": "fiber",
        "elements": [element],
        "strokes": [
            {
                "tool": "marker",
                "color": "#285b49",
                "width": 12,
                "softness": 0.5,
                "points": [[20, 20], [90, 50]],
            }
        ],
    }
    value["document"] = {
        "id": "original",
        "version": 2,
        "title": "水岸 <script>不是代码</script>",
        "width": 900,
        "height": 1200,
        "elements": [],
        "pages": [page, {**page, "id": "page-two"}],
        "privateLocalPath": "/user/secret.json",
    }


def upload(room, **options):
    client, users, _, _ = room
    blob = private.archive(change=rich_document, size=options.pop("size", 64))
    book, response, _ = private.upload(client, users[0], blob, **options)
    assert response.status_code == 200, response.text
    return book, response.json(), blob


@pytest.fixture
def browser(room):
    client, _, _, _ = room
    client.app.state.settings.journal_web_origin = "http://testserver"
    with closing(TestClient(client.app)) as reader:
        yield reader


def pairing(browser, book):
    response = browser.post(f"/reading/api/{book}/pair", headers=ORIGIN)
    assert response.status_code == 200, response.text
    return response.json(), response


def authorize(room, browser, book, meta, user=0):
    pair, _ = pairing(browser, book)
    client, users, _, _ = room
    response = client.post(
        f"{BOOK}/{book}/web-pair",
        headers=users[user],
        json={"code": pair["code"], "sha256": meta["sha256"], "consent": True},
    )
    assert response.status_code == 200, response.text
    return pair


def public_web(room, browser, allow_export=False):
    client, users, _, _ = room
    book, meta, blob = upload(room, allow_export=allow_export)
    pending = public.submit(client, users[0], book, meta).json()
    assert public.review(client, book, pending).status_code == 200
    body = {
        "sha256": meta["sha256"],
        "publicationRevision": pending["publication"]["revision"],
        "consent": True,
    }
    requested = client.post(f"{BOOK}/{book}/web-publication", headers=users[0], json=body)
    assert requested.status_code == 200, requested.text
    web = requested.json()["webPublication"]
    approved = client.post(
        f"{BOOK}/{book}/web-review",
        headers=public.STAFF,
        json={"revision": web["revision"], "sha256": meta["sha256"], "status": "approved"},
    )
    assert approved.status_code == 200, approved.text
    return book, meta, blob, body, web


def test_private_browser_pair_is_scoped_one_use_httponly_and_does_not_grant_other_accounts(room, browser):
    client, users, ids, _ = room
    book, meta, _ = upload(room)
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 401
    assert private.send(client, users[0], ids[1], book).status_code == 201
    pair, response = pairing(browser, book)
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=strict" in cookie and f"Path=/reading/api/{book}" in cookie
    bad = client.post(
        f"{BOOK}/{book}/web-pair",
        headers=users[2],
        json={"code": pair["code"], "sha256": meta["sha256"], "consent": True},
    )
    assert bad.status_code == 404
    body = {"code": pair["code"], "sha256": meta["sha256"], "consent": True}
    assert client.post(f"{BOOK}/{book}/web-pair", headers=users[1], json=body).status_code == 200
    assert client.post(f"{BOOK}/{book}/web-pair", headers=users[1], json=body).status_code == 200
    assert client.post(f"{BOOK}/{book}/web-pair", headers=users[0], json=body).status_code == 409
    view = browser.get(f"/reading/api/{book}/manifest")
    assert view.status_code == 200 and view.json()["access"] == "paired"
    assert len(view.json()["pages"]) == 2
    assert "privateLocalPath" not in view.text and "secret.json" not in view.text
    assert "code" not in view.json() and "reader" not in view.json()
    assert browser.get(f"{BOOK}/{book}").status_code == 401  # Cookie is not a general mobile credential.
    with closing(TestClient(client.app)) as other:
        assert other.get(f"/reading/api/{book}/manifest").status_code == 401


def test_pairing_requires_current_hash_consent_and_matching_book_and_expiry(room, browser, monkeypatch):
    client, users, _, _ = room
    book, meta, _ = upload(room)
    other, other_meta, _ = upload(room, reference="other-book")
    pair, _ = pairing(browser, book)
    body = {"code": pair["code"], "sha256": meta["sha256"], "consent": True}
    for changes in [{"sha256": "f" * 64}, {"consent": False}]:
        assert (
            client.post(f"{BOOK}/{book}/web-pair", headers=users[0], json={**body, **changes}).status_code
            == 409
        )
    assert (
        client.post(
            f"{BOOK}/{other}/web-pair", headers=users[0], json={**body, "sha256": other_meta["sha256"]}
        ).status_code
        == 409
    )
    clock = access.stamp()
    monkeypatch.setattr(access, "stamp", lambda: clock + 301)
    assert client.post(f"{BOOK}/{book}/web-pair", headers=users[0], json=body).status_code == 409
    assert browser.get(f"/reading/api/{book}/status").json()["state"] == "closed"


def test_origin_csrf_and_both_surface_session_end_are_enforced(room, browser):
    client, users, _, _ = room
    book, meta, _ = upload(room)
    assert browser.post(f"/reading/api/{book}/pair").status_code == 403
    assert (
        browser.post(f"/reading/api/{book}/pair", headers={"Origin": "https://attacker.example"}).status_code
        == 403
    )
    pair = authorize(room, browser, book, meta)
    assert browser.delete(f"/reading/api/{book}/session", headers=ORIGIN).status_code == 403
    assert browser.delete(
        f"/reading/api/{book}/session", headers={**ORIGIN, "X-Reader-CSRF": pair["csrf"]}
    ).json()["ended"]
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 401
    authorize(room, browser, book, meta)
    assert client.delete(f"{BOOK}/{book}/web-sessions", headers=users[0]).json()["ended"]
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 401


def test_block_message_removal_and_whole_book_withdrawal_revoke_paired_browser(room, browser):
    client, users, ids, store = room
    book, meta, _ = upload(room)
    sent = private.send(client, users[0], ids[1], book).json()
    authorize(room, browser, book, meta, 1)
    with store.transaction() as db:
        db.execute("INSERT INTO blocks VALUES(?,?)", (ids[0], ids[1]))
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 410
    assert browser.get(f"/reading/api/{book}/media/media-0").status_code == 410
    with store.transaction() as db:
        db.execute("DELETE FROM blocks")
        db.execute(
            "INSERT INTO decisions VALUES('removed',?,'staff','report_removed','2026-12-07')", (sent["id"],)
        )
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 410
    client.delete(f"{BOOK}/{book}", headers=users[0])
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 410
    assert client.delete(f"{BOOK}/{book}/web-sessions", headers=users[1]).status_code == 200


def test_public_community_approval_alone_never_enables_anonymous_web_reading(room, browser):
    client, users, _, _ = room
    book, meta, _ = upload(room)
    pending = public.submit(client, users[0], book, meta).json()
    assert public.review(client, book, pending).status_code == 200
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 401
    body = {
        "sha256": meta["sha256"],
        "publicationRevision": pending["publication"]["revision"],
        "consent": True,
    }
    assert client.post(f"{BOOK}/{book}/web-publication", headers=users[1], json=body).status_code == 404
    response = client.post(f"{BOOK}/{book}/web-publication", headers=users[0], json=body)
    assert response.json()["webPublication"]["status"] == "pending"
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 401
    assert client.get(BOOK + "/web/moderation/queue", headers=users[1]).status_code == 403
    queue = client.get(BOOK + "/web/moderation/queue", headers=public.STAFF).json()
    assert queue["items"][0]["webPublication"]["revision"] == response.json()["webPublication"]["revision"]


def test_anonymous_web_approval_is_revision_bound_and_separately_revocable(room, browser):
    client, users, _, _ = room
    book, meta, _, body, web = public_web(room, browser)
    view = browser.get(f"/reading/api/{book}/manifest")
    assert view.status_code == 200 and view.json()["access"] == "public"
    assert view.headers["cache-control"] == "private, no-store"
    assert view.headers["referrer-policy"] == "no-referrer"
    assert client.delete(f"{BOOK}/{book}/web-publication", headers=users[0]).status_code == 200
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 401
    assert client.get(f"{BOOK}/{book}", headers=users[1]).status_code == 200
    again = client.post(f"{BOOK}/{book}/web-publication", headers=users[0], json=body).json()
    assert again["webPublication"]["revision"] != web["revision"]
    assert (
        client.post(
            f"{BOOK}/{book}/web-review",
            headers=public.STAFF,
            json={"revision": web["revision"], "sha256": meta["sha256"], "status": "approved"},
        ).status_code
        == 409
    )
    current = again["webPublication"]["revision"]
    assert (
        client.post(
            f"{BOOK}/{book}/web-review",
            headers=public.STAFF,
            json={"revision": current, "sha256": meta["sha256"], "status": "approved"},
        ).status_code
        == 200
    )
    client.delete(f"{public.PUB}/{book}", headers=users[0])
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 401
    pending = public.submit(client, users[0], book, meta).json()
    assert public.review(client, book, pending).status_code == 200
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 401
    assert client.get(f"{BOOK}/{book}/web", headers=users[0]).json()["webPublication"]["status"] == "expired"


def test_media_ranges_are_exact_and_archive_download_obeys_existing_copy_policy(room, browser):
    book, meta, blob = upload(room, size=400)
    authorize(room, browser, book, meta)
    media = browser.get(f"/reading/api/{book}/media/media-0")
    assert media.status_code == 200 and media.content == b"original" + b"x" * 392
    partial = browser.get(f"/reading/api/{book}/media/media-0", headers={"Range": "bytes=2-9"})
    assert partial.status_code == 206 and partial.content == media.content[2:10]
    assert partial.headers["content-range"] == "bytes 2-9/400"
    assert (
        browser.get(f"/reading/api/{book}/media/media-0", headers={"Range": "bytes=-7"}).content == b"x" * 7
    )
    for value in ["bytes=1000-", "bytes=6-2", "bytes=-0", "bytes=0-1,4-5"]:
        assert browser.get(f"/reading/api/{book}/media/media-0", headers={"Range": value}).status_code == 416
    assert browser.get(f"/reading/api/{book}/download").status_code == 403
    other, other_meta, other_blob = upload(room, reference="export-allowed", allow_export=True)
    authorize(room, browser, other, other_meta)
    saved = browser.get(f"/reading/api/{other}/download")
    assert saved.content == other_blob and "attachment" in saved.headers["content-disposition"]
    assert len(blob) > 400


def test_invalid_pair_attempts_are_persistently_rate_limited_even_when_transaction_fails(room, browser):
    client, users, _, _ = room
    book, meta, _ = upload(room)
    body = {"code": "ZZZZ-ZZZZ", "sha256": meta["sha256"], "consent": True}
    for _ in range(30):
        assert client.post(f"{BOOK}/{book}/web-pair", headers=users[0], json=body).status_code == 409
    assert client.post(f"{BOOK}/{book}/web-pair", headers=users[0], json=body).status_code == 429


def test_browser_public_reports_have_a_bounded_real_staff_queue(room, browser):
    client, _, _, _ = room
    book, _, _, _, _ = public_web(room, browser)
    for _ in range(5):
        assert browser.post(
            f"/reading/api/{book}/reports", headers=ORIGIN, json={"reason": "包含隐私，请检查全部页面"}
        ).json()["received"]
    assert (
        browser.post(f"/reading/api/{book}/reports", headers=ORIGIN, json={"reason": "one more"}).status_code
        == 429
    )
    assert len(client.get(BOOK + "/web/moderation/queue", headers=public.STAFF).json()["reports"]) == 5


def test_browser_model_has_strict_bounds_and_cannot_export_unknown_local_metadata(room):
    _, _, _, store = room
    book, _, _ = upload(room)
    with store.transaction() as db:
        row = db.execute("SELECT * FROM journal_books WHERE id=?", (book,)).fetchone()
        view = book_web_model.view(db, row)
        assert view["pages"][0]["elements"][0]["src"] == "media-0"
        assert view["pages"][0]["strokes"][0]["points"] == [[20, 20], [90, 50]]
        assert "privateLocalPath" not in json.dumps(view)
    for value in [True, float("inf"), "900", -1]:
        with pytest.raises(ValueError):
            book_web_model.number(value, 1, 6000)


def test_unconfigured_service_fails_honestly_and_secure_config_rejects_credential_urls(room):
    from bird_business.config import BusinessSettings

    client, users, _, _ = room
    book, _, _ = upload(room)
    assert client.get(BOOK + "/capabilities", headers=users[0]).json()["journalWebConfigured"] is False
    assert client.get(f"/reading/{book}").status_code == 503
    for value in [
        "https://user:pass@example.com",
        "https://example.com/path",
        "javascript:alert(1)",
        "https://example.com?token=private",
    ]:
        with pytest.raises(ValueError):
            BusinessSettings(journal_web_origin=value)


def test_approved_sessions_expire_without_becoming_general_or_cross_book_credentials(
    room, browser, monkeypatch
):
    client, users, _, store = room
    book, meta, _ = upload(room)
    pair = authorize(room, browser, book, meta)
    state = client.get(f"{BOOK}/{book}/web", headers=users[0]).json()
    assert state["readerName"] == "林间拾羽" and state["allowExport"] is False
    assert state["sessions"] == 1
    clock = access.stamp()
    monkeypatch.setattr(access, "stamp", lambda: clock + 300)
    retry = client.post(
        f"{BOOK}/{book}/web-pair",
        headers=users[0],
        json={"code": pair["code"], "sha256": meta["sha256"], "consent": True},
    )
    assert retry.status_code == 200 and 1499 <= retry.json()["expiresIn"] <= 1500
    monkeypatch.setattr(access, "stamp", lambda: clock + 1801)
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 401
    assert browser.get(f"/reading/api/{book}/status").json()["state"] == "closed"
    with store.transaction() as db:
        assert db.execute("SELECT count(*) FROM journal_web_sessions").fetchone()[0] == 1
    assert client.get(f"{BOOK}/{book}/web", headers=users[0]).json()["sessions"] == 0


def test_group_membership_and_join_time_remain_live_for_paired_browser(room, browser):
    client, users, ids, store = room
    book, meta, _ = upload(room)
    with store.transaction() as db:
        db.execute(
            "INSERT INTO bird_groups VALUES('web-room',?,'水岸小队','2026-12-07','web-room-ref')", (ids[0],)
        )
        for member, joined in [(ids[0], "2026-12-01"), (ids[1], "2026-12-01"), (ids[2], "2099-01-01")]:
            db.execute(
                "INSERT INTO group_members VALUES('web-room',?,'joined',?,?,?)",
                (member, ids[0], joined, joined),
            )
    response = client.post(
        private.ROOT + "/groups/web-room/messages",
        headers=users[0],
        json={"body": "共享整本", "reference": "web-group-book", "card": {"kind": "book", "id": book}},
    )
    assert response.status_code == 201
    authorize(room, browser, book, meta, 1)
    assert browser.get(f"/reading/api/{book}/manifest").status_code == 200
    with store.transaction() as db:
        db.execute("UPDATE group_members SET state='left' WHERE room='web-room' AND member=?", (ids[1],))
    assert browser.get(f"/reading/api/{book}/media/media-0").status_code == 410
    pair, _ = pairing(browser, book)
    assert (
        client.post(
            f"{BOOK}/{book}/web-pair",
            headers=users[2],
            json={"code": pair["code"], "sha256": meta["sha256"], "consent": True},
        ).status_code
        == 404
    )


def test_stream_rechecks_each_chunk_and_stops_on_revocation_before_next_bytes(room, browser):
    from starlette.requests import Request

    from bird_business.book_web import stream

    client, users, _, store = room
    book, meta, _ = upload(room, size=600000, allow_export=True)
    authorize(room, browser, book, meta)
    cookie = access.cookie_name(book) + "=" + browser.cookies.get(access.cookie_name(book))
    request = Request(
        {
            "type": "http",
            "method": "GET",
            "path": f"/reading/api/{book}/download",
            "headers": [(b"cookie", cookie.encode())],
            "app": client.app,
            "client": ("127.0.0.1", 12345),
        }
    )
    iterator = stream(store, request, book, 0, meta["bytes"], True)
    assert len(next(iterator)) == private.books.CHUNK
    assert client.delete(f"{BOOK}/{book}", headers=users[0]).status_code == 200
    assert list(iterator) == []


def test_web_review_requires_staff_and_downloads_exact_original_even_after_public_withdrawal(room, browser):
    client, users, _, _ = room
    book, meta, blob, _, web = public_web(room, browser)
    assert client.get(f"{BOOK}/{book}/web-review", headers=users[0]).status_code == 403
    info = client.get(f"{BOOK}/{book}/web-review", headers=public.STAFF)
    assert info.status_code == 200 and info.json()["sha256"] == meta["sha256"]
    assert client.delete(private.ROOT + "/book-publications/" + book, headers=users[0]).status_code == 200
    part = client.get(f"{BOOK}/{book}/web-review/chunks/0", headers=public.STAFF)
    import base64

    assert base64.b64decode(part.json()["data"]) == blob
    assert (
        client.post(
            f"{BOOK}/{book}/web-review",
            headers=public.STAFF,
            json={"revision": web["revision"], "sha256": meta["sha256"], "status": "approved"},
        ).status_code
        == 409
    )
    assert client.get(f"{BOOK}/{book}/web-review/chunks/999", headers=public.STAFF).status_code == 422


def test_source_assets_are_allowlisted_packaged_and_have_strict_browser_headers(room, browser):
    from bird_business.book_web import WEB

    book, _, _ = upload(room)
    shell = browser.get(f"/reading/{book}")
    assert shell.status_code == 200
    assert "no-store" in shell.headers["cache-control"]
    assert "frame-ancestors 'none'" in shell.headers["content-security-policy"]
    assert shell.headers["referrer-policy"] == "no-referrer"
    for path in WEB.rglob("*"):
        if path.is_file() and path.name != "index.html":
            response = browser.get("/reading/assets/" + path.relative_to(WEB).as_posix())
            assert response.status_code == 200, path.name
            assert response.content == path.read_bytes()
    for name in ["private.env", "index.html", "papers/unapproved.png", "icons/../../config.py"]:
        assert browser.get("/reading/assets/" + name).status_code in (404, 422)


@pytest.mark.parametrize(
    "change",
    [
        {"x": True},
        {"w": 0},
        {"opacity": float("nan")},
        {"rotation": 3601},
        {"type": "unknown-decoration"},
        {"color": "url(https://example.com)"},
        {"font": "unlicensed-font"},
        {"fontSize": 501},
        {"text": "x" * 40001},
        {"bodyStyle": {"textAlign": "invalid"}},
        {"maxLines": -1},
        {"title": "x" * 1001},
    ],
)
def test_malformed_web_elements_fail_closed_instead_of_executing_or_silently_dropping_content(change):
    item = {"id": "text", "type": "text", "x": 10, "y": 10, "w": 200, "h": 200, **change}
    with pytest.raises((ValueError, TypeError)):
        book_web_model.element(item, {})


def test_browser_progress_scopes_separate_public_and_each_confirmed_account(room, browser):
    client, users, ids, _ = room
    book, meta, _, _, _ = public_web(room, browser)
    public_scope = browser.get(f"/reading/api/{book}/manifest").json()["progressScope"]
    authorize(room, browser, book, meta)
    owner_scope = browser.get(f"/reading/api/{book}/manifest").json()["progressScope"]
    assert client.delete(f"{BOOK}/{book}/web-sessions", headers=users[0]).json()["ended"]
    assert private.send(client, users[0], ids[1], book).status_code == 201
    authorize(room, browser, book, meta, 1)
    reader_scope = browser.get(f"/reading/api/{book}/manifest").json()["progressScope"]
    assert len({public_scope, owner_scope, reader_scope}) == 3
    assert all(len(value) == 24 for value in [public_scope, owner_scope, reader_scope])


def test_web_origin_is_canonical_and_secure_cookie_cannot_be_downgraded(room):
    from bird_business.config import BusinessSettings

    assert (
        BusinessSettings(journal_web_origin="https://Reader.Example:443/").journal_web_origin
        == "https://reader.example"
    )
    assert BusinessSettings(journal_web_origin="http://LOCALHOST:80").journal_web_origin == "http://localhost"
    for invalid in ["https://example.com:70000", "https://example.com:0", "https://bad host.example"]:
        with pytest.raises(ValueError):
            BusinessSettings(journal_web_origin=invalid)
    client, _, _, _ = room
    book, _, _ = upload(room)
    client.app.state.settings.journal_web_origin = "https://reader.example"
    with closing(TestClient(client.app, base_url="https://reader.example")) as secure:
        result = secure.post(f"/reading/api/{book}/pair", headers={"Origin": "https://reader.example"})
        assert result.status_code == 200
        assert "Secure" in result.headers["set-cookie"] and "HttpOnly" in result.headers["set-cookie"]


def test_scoped_cookie_and_quotas_survive_a_service_restart_without_storing_their_plaintext(room, browser):
    from bird_business.app import create_app

    client, _, _, store = room
    book, meta, _ = upload(room)
    pair = authorize(room, browser, book, meta)
    secret = browser.cookies.get(access.cookie_name(book))
    with store.transaction() as db:
        saved = dict(db.execute("SELECT * FROM journal_web_sessions WHERE book=?", (book,)).fetchone())
        assert saved["secret_hash"] == access.digest(secret)
        assert pair["code"].replace("-", "") not in json.dumps(saved)
        assert secret not in json.dumps(saved)
    with TestClient(create_app(client.app.state.settings)) as restarted:
        restarted.cookies.update(browser.cookies)
        assert restarted.get(f"/reading/api/{book}/manifest").status_code == 200
        with restarted.app.state.community.transaction() as db:
            assert (
                db.execute("SELECT count(*) FROM journal_web_limits WHERE scope='approve'").fetchone()[0] == 1
            )


def test_all_journal_ornaments_have_readable_files_and_preserve_geometry():
    from bird_business.book_web import WEB

    names = {path.stem for path in (WEB / "decorations").glob("*.png")}
    assert names == book_web_model.DECORATIONS
    assert {"tit", "egret", "swallow", "tape", "fern"} <= names
    for kind in names:
        raw = (WEB / "decorations" / (kind + ".png")).read_bytes()
        assert raw.startswith(b"\x89PNG\r\n\x1a\n")
        width, height = (int.from_bytes(raw[i : i + 4], "big") for i in (16, 20))
        assert max(width, height) >= 360
        item = {"id": kind, "type": kind, "x": 40, "y": 20, "w": width / 2, "h": height / 2}
        projected = book_web_model.element(item, {})
        assert all(projected[key] == value for key, value in item.items())
    with pytest.raises(ValueError):
        book_web_model.element({**item, "type": "unknown-bird"}, {})


def test_web_manifest_keeps_independent_heading_and_body_styles():
    title = {"font": "brush", "fontSize": 49, "color": "#1e3652", "bold": True, "textAlign": "center"}
    body = {"font": "hand", "fontSize": 23, "color": "#214535", "italic": True, "underline": True}
    item = book_web_model.element(
        {
            "id": "heading",
            "type": "text",
            "x": 20,
            "y": 40,
            "w": 620,
            "h": 180,
            "title": "一池新绿",
            "text": "湖面泛起一道浅浅的波纹。",
            "font": "sans",
            "titleStyle": title,
            "bodyStyle": body,
        },
        {},
    )
    assert title.items() <= item["titleStyle"].items()
    assert body.items() <= item["bodyStyle"].items()
