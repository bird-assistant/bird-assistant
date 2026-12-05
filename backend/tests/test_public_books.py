import base64

import pytest
import test_private_books as private
from test_private_books import BOOK, ROOT, archive, send, upload

room = private.room

PUB = ROOT + "/book-publications"
STAFF = {"Authorization": "Bearer book-review"}


def submit(client, author, book, meta):
    return client.post(PUB + "/" + book, headers=author, json={"sha256": meta["sha256"], "consent": True})


def review(client, book, meta, status="approved", **changes):
    return client.post(
        PUB + "/" + book + "/review",
        headers=STAFF,
        json={
            "status": status,
            "revision": meta["publication"]["revision"],
            "sha256": meta["sha256"],
            **changes,
        },
    )


def public_book(room):
    client, (author, _, _), _, _ = room
    book, result, blob = upload(client, author)
    pending = submit(client, author, book, result.json()).json()
    assert review(client, book, pending).status_code == 200
    return book, pending, blob


def test_public_book_requires_consent_and_review_before_any_reader_access(room):
    client, (author, reader, stranger), _, _ = room
    book, result, blob = upload(client, author)
    meta = result.json()
    assert meta["publication"] == {"status": "private"} and not meta["public"]
    assert client.get(PUB).status_code == 401
    assert client.get(f"{BOOK}/{book}", headers=stranger).status_code == 404
    for body in [{"consent": False, "sha256": meta["sha256"]}, {"consent": True, "sha256": "0" * 64}]:
        assert client.post(PUB + "/" + book, headers=author, json=body).status_code == 409
    pending = submit(client, author, book, meta).json()
    assert pending["publication"]["status"] == "pending" and not pending["public"]
    assert submit(client, author, book, meta).json()["publication"] == pending["publication"]
    assert client.get(PUB, headers=reader).json() == {"items": [], "more": False}
    assert client.get(f"{BOOK}/{book}/chunks/0", headers=stranger).status_code == 404
    assert client.get(PUB + "/moderation/queue", headers=reader).status_code == 403
    queue = client.get(PUB + "/moderation/queue", headers=STAFF).json()["items"]
    assert queue[0]["id"] == book
    assert client.get(f"{PUB}/{book}/review/chunks/0", headers=reader).status_code == 403
    chunk = client.get(f"{PUB}/{book}/review/chunks/0", headers=STAFF).json()
    assert base64.b64decode(chunk["data"]) == blob
    assert review(client, book, pending).status_code == 200
    public = client.get(f"{BOOK}/{book}", headers=stranger).json()
    assert public["public"] and not public["owned"] and not public["allowExport"]
    assert "publication" not in public
    assert client.get(PUB, headers=stranger).json()["items"][0]["id"] == book
    assert client.get(f"{BOOK}/{book}").status_code == 401
    assert client.get(f"{BOOK}/{book}", headers=stranger).headers["cache-control"] == "private, no-store"
    assert client.put(f"{BOOK}/{book}/collection", headers=stranger).status_code == 200
    assert review(client, book, pending).status_code == 409


def test_public_withdrawal_preserves_private_grants_and_fences_stale_review(room):
    client, (author, reader, stranger), ids, _ = room
    book, meta, _ = public_book(room)
    assert send(client, author, ids[1], book).status_code == 201
    assert client.delete(f"{PUB}/{book}", headers=stranger).status_code == 404
    assert client.delete(f"{PUB}/{book}", headers=author).json()["public"] is False
    assert client.get(f"{BOOK}/{book}", headers=stranger).status_code == 404
    assert client.get(f"{PUB}/{book}/review/chunks/0", headers=STAFF).status_code == 404
    assert client.get(f"{BOOK}/{book}", headers=reader).status_code == 200
    assert review(client, book, meta).status_code == 409
    pending = submit(client, author, book, meta).json()
    assert pending["publication"]["revision"] != meta["publication"]["revision"]
    assert review(client, book, meta).status_code == 409
    assert review(client, book, pending, sha256="f" * 64).status_code == 409
    assert review(client, book, pending).status_code == 200
    assert client.get(f"{BOOK}/{book}", headers=stranger).status_code == 200
    assert review(client, book, pending, "rejected", reason="请移除敏感信息").status_code == 200
    assert client.get(f"{BOOK}/{book}", headers=stranger).status_code == 404
    owner = client.get(f"{BOOK}/{book}", headers=author).json()
    assert owner["publication"]["reason"] == "请移除敏感信息"


def test_public_books_respect_blocks_and_full_withdrawal_on_every_chunk(room):
    client, (author, reader, _), ids, database = room
    book, _, _ = public_book(room)
    with database.transaction() as db:
        db.execute("INSERT INTO blocks VALUES(?,?)", (ids[1], ids[0]))
    assert client.get(PUB, headers=reader).json()["items"] == []
    assert client.get(f"{BOOK}/{book}/chunks/0", headers=reader).status_code == 404
    with database.transaction() as db:
        db.execute("DELETE FROM blocks")
    assert client.get(f"{BOOK}/{book}/chunks/0", headers=reader).status_code == 200
    assert client.delete(f"{BOOK}/{book}", headers=author).status_code == 200
    assert client.get(PUB, headers=reader).json()["items"] == []
    assert client.get(f"{BOOK}/{book}", headers=reader).status_code == 404
    assert client.get(f"{PUB}/{book}/review/chunks/0", headers=STAFF).status_code == 404


@pytest.mark.parametrize("route,method", [("", "post"), ("", "delete"), ("/review", "post")])
def test_reader_cannot_change_another_authors_publication(room, route, method):
    client, (author, reader, _), _, _ = room
    book, result, _ = upload(client, author)
    pending = submit(client, author, book, result.json()).json()
    body = (
        {"sha256": pending["sha256"], "consent": True}
        if route == ""
        else {
            "sha256": pending["sha256"],
            "revision": pending["publication"]["revision"],
            "status": "approved",
        }
    )
    response = client.request(
        method, PUB + "/" + book + route, headers=reader, **({"json": body} if method == "post" else {})
    )
    assert response.status_code in {403, 404}


def test_rate_limit_and_validation_never_publish_silently(room):
    client, (author, _, _), _, _ = room
    book, result, _ = upload(client, author)
    meta = result.json()
    for _ in range(20):
        assert submit(client, author, book, meta).status_code == 200
        assert client.delete(PUB + "/" + book, headers=author).status_code == 200
    assert submit(client, author, book, meta).status_code == 429
    assert (
        client.post(
            PUB + "/" + book, headers=author, json={"sha256": meta["sha256"], "consent": "true"}
        ).status_code
        == 422
    )


def test_public_listing_paginates_after_block_filter_and_retains_original_export_policy(room):
    client, (author, reader, _), ids, database = room
    book, meta, _ = public_book(room)
    with database.transaction() as db:
        original = db.execute("SELECT * FROM journal_books WHERE id=?", (book,)).fetchone()
        for index in range(22):
            copy = list(original)
            copy[0] = "book_" + f"{index:032x}"
            copy[2] = "test-pagination-" + str(index)
            db.execute("INSERT INTO journal_books VALUES(?,?,?,?,?,?,?,?,?,?)", copy)
            db.execute(
                "INSERT INTO journal_book_publications VALUES(?,'approved',?,?,?,'')",
                (copy[0], meta["publication"]["revision"], meta["publication"]["submitted"], "2026-12-05"),
            )
    first = client.get(PUB, headers=reader).json()
    last = client.get(PUB + "?offset=20", headers=reader).json()
    assert len(first["items"]) == 20 and first["more"]
    assert len(last["items"]) == 3 and not last["more"]
    assert not ({r["id"] for r in first["items"]} & {r["id"] for r in last["items"]})
    assert all(not r["allowExport"] for r in first["items"])
    assert client.get(PUB + "?offset=-1", headers=reader).status_code == 422
    with database.transaction() as db:
        db.execute("INSERT INTO blocks VALUES(?,?)", (ids[0], ids[1]))
    assert client.get(PUB, headers=reader).json() == {"items": [], "more": False}


def test_review_download_checks_bytes_and_refuses_overwrite(tmp_path):
    import hashlib

    from bird_business.book_moderation import download
    from bird_business.book_storage import CHUNK, checksum

    raw = archive()
    meta = {
        "id": "book_" + "a" * 32,
        "bytes": len(raw),
        "chunkBytes": CHUNK,
        "sha256": hashlib.sha256(raw).hexdigest(),
        "chunks": 1,
    }

    def part(_path):
        return {"position": 0, "data": base64.b64encode(raw).decode(), "checksum": checksum(raw)}

    path = tmp_path / "review.birdjournal"
    download(meta, path, part)
    assert path.read_bytes() == raw
    with pytest.raises(FileExistsError):
        download(meta, path, part)
    with pytest.raises(ValueError, match="mismatch"):
        download({**meta, "sha256": "0" * 64}, tmp_path / "invalid.birdjournal", part)


def test_public_reports_reach_staff_and_can_remove_approved_access(room):
    client, (author, reader, stranger), _, _ = room
    book, meta, _ = public_book(room)
    report = f"{PUB}/{book}/reports"
    assert client.post(report, headers=author, json={"reason": "own"}).status_code == 404
    assert client.post(report, headers=reader, json={"reason": "  "}).status_code == 422
    assert client.post(report, headers=reader, json={"reason": "包含敏感信息"}).status_code == 200
    assert client.post(report, headers=reader, json={"reason": "重复"}).status_code == 200
    queue = client.get(PUB + "/moderation/queue", headers=STAFF).json()
    assert len(queue["reports"]) == 1
    assert queue["reports"][0]["reason"] == "包含敏感信息"
    assert queue["reports"][0]["book"]["publication"]["revision"] == meta["publication"]["revision"]
    assert review(client, book, meta, "rejected", reason="移除敏感信息").status_code == 200
    assert client.get(f"{BOOK}/{book}", headers=stranger).status_code == 404
    assert client.get(PUB + "/moderation/queue", headers=STAFF).json()["reports"] == []
    assert client.post(report, headers=reader, json={"reason": "再次"}).status_code == 404
