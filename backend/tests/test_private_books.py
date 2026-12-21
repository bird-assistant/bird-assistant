import base64
import json
import struct

import pytest
from fastapi.testclient import TestClient

from bird_business import book_storage as books
from bird_business.app import create_app
from bird_business.config import BusinessSettings

ROOT = "/api/v1/community"
BOOK = ROOT + "/books"


@pytest.fixture
def room(tmp_path):
    app = create_app(
        BusinessSettings(
            database_path=tmp_path / "books.sqlite",
            api_keys="book-review",
            allow_anonymous=False,
            mobile_signing_key="b" * 64,
        )
    )
    with TestClient(app) as client:
        users = [
            {"Authorization": "Bearer " + app.state.auth.issue(name)}
            for name in ["author", "reader", "stranger"]
        ]
        ids = []
        for i, header in enumerate(users):
            result = client.put(
                ROOT + "/account",
                headers=header,
                json={"handle": "book" + str(i + 1), "nickname": ["林间拾羽", "水岸散步", "未获授权"][i]},
            )
            assert result.status_code == 200, result.text
            ids.append(result.json()["id"])
        with app.state.community.transaction() as db:
            for first, second in [(ids[0], ids[1]), (ids[1], ids[2])]:
                first, second = sorted((first, second))
                db.execute(
                    "INSERT INTO friendships VALUES(?,?,?,'friends','2026-12-04')", (first, second, first)
                )
        yield client, users, ids, app.state.community


def archive(*, size=20, version=1, change=None):
    media = [{"id": "media-0", "size": size, "extension": ".jpg"}]
    document = {
        "version": 1,
        "title": "水岸的两页",
        "elements": [{"id": "photo", "type": "photo", "src": "bird-readonly:media-0"}],
    }
    data = {
        "kind": "bird-assistant-readonly-journal",
        "version": version,
        "created": "2026-12-05T01:00:00Z",
        "author": "文件署名",
        "document": document,
        "media": media,
    }
    if change:
        change(data)
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    image = b"original" + b"x" * (size - 8)
    return (
        b"BIRDRO01"
        + struct.pack("<I", len(raw))
        + raw
        + struct.pack("<I", books.checksum(raw))
        + image
        + struct.pack("<I", books.checksum(image))
    )


def upload(client, who, blob=None, reference="book-file", allow_export=False):
    blob = blob or archive()
    result = client.post(
        BOOK,
        headers=who,
        json={
            "reference": reference,
            "bytes": len(blob),
            "checksum": books.checksum(blob),
            "allowExport": allow_export,
        },
    )
    assert result.status_code == 201, result.text
    book = result.json()["id"]
    for position, start in enumerate(range(0, len(blob), books.CHUNK)):
        part = blob[start : start + books.CHUNK]
        response = client.put(
            f"{BOOK}/{book}/chunks/{position}",
            headers=who,
            json={"data": base64.b64encode(part).decode(), "checksum": books.checksum(part)},
        )
        assert response.status_code == 200, response.text
    return book, client.post(f"{BOOK}/{book}/complete", headers=who), blob


def send(client, author, reader_id, book, reference="book-message"):
    return client.post(
        ROOT + "/messages/" + reader_id,
        headers=author,
        json={"body": "给你一本手帐", "reference": reference, "card": {"kind": "book", "id": book}},
    )


def test_private_book_transport_is_authenticated_complete_and_byte_exact(room):
    client, (author, reader, _), _, _store = room
    assert client.get(BOOK + "/capabilities").status_code == 401
    assert client.get(BOOK + "/capabilities", headers=author).json()["publicPublishing"] is True
    book, result, blob = upload(client, author, archive(size=books.CHUNK + 64))
    assert result.status_code == 200, result.text
    meta = result.json()
    assert meta["title"] == "水岸的两页" and meta["pages"] == 1 and meta["owned"] and not meta["allowExport"]
    assert len(meta["sha256"]) == 64 and meta["nextChunk"] == 2
    downloaded = b"".join(
        base64.b64decode(client.get(f"{BOOK}/{book}/chunks/{i}", headers=author).json()["data"])
        for i in range(meta["chunks"])
    )
    assert downloaded == blob
    assert client.get(f"{BOOK}/{book}", headers=author).json()["binaryWindow"] == 4
    window = client.get(f"{BOOK}/{book}/windows/0", headers=author)
    assert window.headers["cache-control"] == "private, no-store"
    assert window.headers["vary"] == "Authorization"
    offset = 0
    for i in range(2):
        part = blob[i * books.CHUNK : (i + 1) * books.CHUNK]
        assert window.content[offset : offset + 12] == struct.pack("<III", i, len(part), books.checksum(part))
        offset += 12
        assert window.content[offset : offset + len(part)] == part
        offset += len(part)
    assert len(window.content) == offset
    assert client.get(f"{BOOK}/{book}/windows/2", headers=author).status_code == 404
    for route in [f"{BOOK}/{book}", f"{BOOK}/{book}/chunks/0", f"{BOOK}/{book}/windows/0"]:
        assert client.get(route, headers=reader).status_code == 404
        assert client.get(route).status_code == 401


def test_actual_direct_message_grants_reading_but_never_redistribution(room):
    client, (author, reader, stranger), (a, r, s), store = room
    book, result, _ = upload(client, author, allow_export=True)
    sent = send(client, author, r, book)
    assert sent.status_code == 201, sent.text
    assert client.get(f"{BOOK}/{book}", headers=reader).json()["allowExport"]
    assert client.get(f"{BOOK}/{book}", headers=stranger).status_code == 404
    forwarded = send(client, reader, s, book, "forbidden-forward")
    assert forwarded.status_code == 403
    with store.transaction() as db:
        assert not db.execute(
            "SELECT 1 FROM messages WHERE sender=? AND ref='forbidden-forward'", (r,)
        ).fetchone()
    assert client.put(f"{BOOK}/{book}/collection", headers=reader).json()["collected"]
    assert client.get(BOOK + "/collected", headers=reader).json()["items"][0]["id"] == book
    # A different device/token for the same subject sees the server-owned collection.
    token = client.app.state.auth.issue("reader")
    assert (
        client.get(BOOK + "/collected", headers={"Authorization": "Bearer " + token}).json()["items"][0]["id"]
        == book
    )
    client.delete(f"{BOOK}/{book}", headers=author)
    assert client.get(f"{BOOK}/{book}", headers=reader).status_code == 404
    assert client.get(f"{BOOK}/{book}/chunks/0", headers=reader).status_code == 404
    assert client.get(f"{BOOK}/{book}/windows/0", headers=reader).status_code == 404
    stale = client.get(BOOK + "/collected", headers=reader).json()["items"][0]
    assert not stale["available"] and stale["title"] == "共享手帐已不可访问" and "ownerName" not in stale
    assert client.delete(f"{BOOK}/{book}/collection", headers=reader).json()["collected"] is False
    with store.transaction() as db:
        assert db.execute("SELECT count(*) FROM journal_book_chunks WHERE book=?", (book,)).fetchone()[0] == 0


def test_group_access_follows_join_time_membership_blocks_and_moderation(room):
    client, (author, reader, stranger), (a, r, s), store = room
    book, _, _ = upload(client, author)
    with store.transaction() as db:
        db.execute(
            "INSERT INTO bird_groups VALUES('test-room',?,'水岸小队','2026-12-05T00:00:00Z','room-ref')", (a,)
        )
        for member, joined in [(a, "2026-12-04"), (r, "2026-12-04"), (s, "2099-01-01")]:
            db.execute(
                "INSERT INTO group_members VALUES('test-room',?,'joined',?,?,?)", (member, a, joined, joined)
            )
    result = client.post(
        ROOT + "/groups/test-room/messages",
        headers=author,
        json={"body": "共享整本", "reference": "group-book", "card": {"kind": "book", "id": book}},
    )
    assert result.status_code == 201, result.text
    message = result.json()["id"]
    assert client.get(f"{BOOK}/{book}", headers=reader).status_code == 200
    assert client.get(f"{BOOK}/{book}", headers=stranger).status_code == 404
    with store.transaction() as db:
        db.execute("UPDATE group_members SET state='left' WHERE room='test-room' AND member=?", (r,))
    assert client.get(f"{BOOK}/{book}", headers=reader).status_code == 404
    with store.transaction() as db:
        db.execute("UPDATE group_members SET state='joined' WHERE room='test-room' AND member=?", (r,))
        db.execute("INSERT INTO blocks VALUES(?,?)", (r, a))
    assert client.get(f"{BOOK}/{book}", headers=reader).status_code == 404
    with store.transaction() as db:
        db.execute("DELETE FROM blocks")
        db.execute(
            "INSERT INTO decisions VALUES('removed',?,'admin','report_removed','2026-12-05')", (message,)
        )
    assert client.get(f"{BOOK}/{book}", headers=reader).status_code == 404


def test_upload_resume_rejects_changed_retries_order_and_incomplete_commit(room):
    client, (author, _, _), _, _ = room
    blob = archive(size=books.CHUNK + 32)
    body = {"reference": "resume", "bytes": len(blob), "checksum": books.checksum(blob), "allowExport": False}
    first = client.post(BOOK, headers=author, json=body).json()
    book = first["id"]
    assert client.post(BOOK, headers=author, json=body).json()["id"] == book
    assert client.post(BOOK, headers=author, json={**body, "allowExport": True}).status_code == 409
    tail = blob[books.CHUNK :]
    assert (
        client.put(
            f"{BOOK}/{book}/chunks/1",
            headers=author,
            json={"data": base64.b64encode(tail).decode(), "checksum": books.checksum(tail)},
        ).status_code
        == 409
    )
    assert client.post(f"{BOOK}/{book}/complete", headers=author).status_code == 409
    part = blob[: books.CHUNK]
    chunk = {"data": base64.b64encode(part).decode(), "checksum": books.checksum(part)}
    for _ in range(2):
        assert client.put(f"{BOOK}/{book}/chunks/0", headers=author, json=chunk).status_code == 200
    assert client.post(BOOK, headers=author, json=body).json()["nextChunk"] == 1
    changed = b"x" + part[1:]
    assert (
        client.put(
            f"{BOOK}/{book}/chunks/0",
            headers=author,
            json={"data": base64.b64encode(changed).decode(), "checksum": books.checksum(changed)},
        ).status_code
        == 409
    )
    assert (
        client.put(
            f"{BOOK}/{book}/chunks/1", headers=author, json={"data": "!!!!", "checksum": 0}
        ).status_code
        == 422
    )


@pytest.mark.parametrize(
    "case",
    [
        "checksum",
        "outside",
        "version",
        "duplicate",
        "unreferenced",
        "trailing",
        "extension",
        "nan",
        "duplicate-key",
    ],
)
def test_malformed_archives_never_become_readable(room, case):
    client, (author, reader, _), _, _ = room

    def change(data):
        if case == "outside":
            data["document"]["elements"][0]["src"] = "https://outside.invalid/file"
        if case == "version":
            data["version"] = 99
        if case == "duplicate":
            data["media"].append(dict(data["media"][0]))
        if case == "unreferenced":
            data["document"]["elements"] = []
        if case == "extension":
            data["media"][0]["extension"] = ".exe"

        if case == "nan":
            data["document"]["width"] = float("nan")

    blob = archive(change=change)
    if case == "duplicate-key":
        length = struct.unpack("<I", blob[8:12])[0]
        raw = blob[12 : 12 + length].replace(b'"title":', b'"title":"ambiguous","title":', 1)
        blob = (
            blob[:8]
            + struct.pack("<I", len(raw))
            + raw
            + struct.pack("<I", books.checksum(raw))
            + blob[16 + length :]
        )
    if case == "checksum":
        blob = blob[:-1] + bytes([blob[-1] ^ 1])
    if case == "trailing":
        blob += b"extra"
    book, result, _ = upload(client, author, blob)
    assert result.status_code == 422, result.text
    assert client.get(f"{BOOK}/{book}", headers=author).status_code == 404
    assert client.get(f"{BOOK}/{book}", headers=reader).status_code == 404


def test_quota_old_staging_cleanup_and_withdrawal_are_owner_scoped(room, monkeypatch):
    client, (author, reader, _), _, store = room
    book, _, _ = upload(client, author)
    assert client.delete(f"{BOOK}/{book}", headers=reader).status_code == 404
    monkeypatch.setattr(books, "OWNER_BYTES", 16)
    assert (
        client.post(
            BOOK, headers=author, json={"reference": "over", "bytes": 20, "checksum": 1, "allowExport": False}
        ).status_code
        == 429
    )
    monkeypatch.setattr(books, "OWNER_BYTES", 96 * 1024 * 1024)
    body = {"reference": "old", "bytes": 32, "checksum": 1, "allowExport": False}
    staged = client.post(BOOK, headers=author, json=body).json()["id"]
    with store.transaction() as db:
        db.execute("UPDATE journal_books SET created='2000-01-01' WHERE id=?", (staged,))
    new = client.post(BOOK, headers=author, json=body).json()["id"]
    assert new != staged
    for route in ["/owned?offset=-1", "/collected?offset=10001"]:
        assert client.get(BOOK + route, headers=author).status_code == 422


def test_validation_does_not_hold_the_community_lock_or_resurrect_a_withdrawn_book(room, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event

    client, (author, reader, _), _, store = room
    blob = archive()
    response = client.post(
        BOOK,
        headers=author,
        json={
            "reference": "cancel-check",
            "bytes": len(blob),
            "checksum": books.checksum(blob),
            "allowExport": False,
        },
    )
    book = response.json()["id"]
    assert (
        client.put(
            f"{BOOK}/{book}/chunks/0",
            headers=author,
            json={"data": base64.b64encode(blob).decode(), "checksum": books.checksum(blob)},
        ).status_code
        == 200
    )
    entered, release = Event(), Event()
    original = books.validate

    def held(db, row):
        entered.set()
        assert release.wait(5)
        return original(db, row)

    monkeypatch.setattr(books, "validate", held)
    with ThreadPoolExecutor(max_workers=1) as pool:
        result = pool.submit(client.post, f"{BOOK}/{book}/complete", headers=author)
        try:
            assert entered.wait(3)
            assert client.get(ROOT + "/me", headers=reader).status_code == 200
            assert client.delete(f"{BOOK}/{book}", headers=author).status_code == 200
        finally:
            release.set()
        assert result.result(timeout=5).status_code == 404
    assert client.get(f"{BOOK}/{book}", headers=author).status_code == 404
    with store.transaction() as db:
        assert db.execute("SELECT state FROM journal_books WHERE id=?", (book,)).fetchone()[0] == "withdrawn"


def test_private_book_responses_disable_shared_and_browser_caches(room):
    client, (author, _, _), _, _ = room
    book, result, _ = upload(client, author)
    for path in [
        BOOK + "/capabilities",
        f"{BOOK}/{book}",
        f"{BOOK}/{book}/chunks/0",
        BOOK + "/owned",
        BOOK + "/collected",
    ]:
        response = client.get(path, headers=author)
        assert response.status_code == 200
        assert "no-store" in response.headers["cache-control"]
        assert response.headers["vary"] == "Authorization"
