"""Movie jobs preserve account boundaries, cancellation ordering and ordinary books."""

import base64
import hashlib
import json
import struct
import time

import pytest
import test_private_books
from test_private_books import BOOK, ROOT, archive, send, upload

from bird_business import book_storage as b
from bird_business import journal_movies as m

room = test_private_books.room
MOVIES = "/api/v1/journal/movies"


@pytest.fixture
def enabled(room, monkeypatch):
    client, users, ids, store = room
    client.app.state.settings.journal_movie_enabled = True
    monkeypatch.setattr(m, "available", lambda _: True)
    queue = []
    monkeypatch.setattr(client.app.state.journal_movies, "enqueue", queue.append)
    return client, users, ids, store, queue


def reserve(client, who, reference="film-one"):
    response = client.post(
        MOVIES,
        headers=who,
        json={"reference": reference, "source": "owned-journal", "title": "两页的声音", "consent": True},
    )
    assert response.status_code == 201, response.text
    return response.json()


def prepared_archive():
    raw = b"page-raster-fixture"
    document = {
        "version": 2,
        "id": "owned-journal",
        "title": "Film",
        "width": 64,
        "height": 64,
        "ratio": "1:1",
        "pages": [{"id": "first", "elements": [], "backgroundImage": {"src": "bird-readonly:media-0"}}],
        "elements": [],
        "activePageId": "first",
        "coverPageId": "first",
    }
    manifest = {
        "kind": "bird-assistant-readonly-journal",
        "version": 3,
        "created": "2026-12-06T01:00:00Z",
        "author": "Local raster",
        "document": document,
        "media": [{"id": "media-0", "extension": ".png", "size": len(raw)}],
    }
    meta = json.dumps(manifest, separators=(",", ":")).encode()
    return (
        b"BIRDRO01"
        + struct.pack("<I", len(meta))
        + meta
        + struct.pack("<I", b.checksum(meta))
        + raw
        + struct.pack("<I", b.checksum(raw))
    )


def input_book(client, who, job, *, finish=True):
    blob = prepared_archive()
    response = client.post(
        BOOK,
        headers=who,
        json={
            "reference": job["inputReference"],
            "bytes": len(blob),
            "checksum": b.checksum(blob),
            "allowExport": False,
            "movieInput": True,
        },
    )
    assert response.status_code == 201, response.text
    ident = response.json()["id"]
    response = client.put(
        BOOK + "/" + ident + "/chunks/0",
        headers=who,
        json={"data": base64.b64encode(blob).decode(), "checksum": b.checksum(blob)},
    )
    assert response.status_code == 200, response.text
    if finish:
        response = client.post(BOOK + "/" + ident + "/complete", headers=who)
        assert response.status_code == 200, response.text
    return ident


def attach(client, who, job, book):
    return client.put(
        MOVIES + "/" + job["id"] + "/input", headers=who, json={"inputBook": book, "consent": True}
    )


def test_disabled_and_explicit_consent_boundaries(room):
    client, (who, _, _), _, _ = room
    assert client.get(MOVIES + "/capabilities", headers=who).json()["enabled"] is False
    body = {"reference": "new", "source": "book", "title": "Title", "consent": True}
    assert client.post(MOVIES, headers=who, json=body).status_code == 503
    body["consent"] = False
    assert client.post(MOVIES, headers=who, json=body).status_code == 422
    body["consent"] = "true"
    assert client.post(MOVIES, headers=who, json=body).status_code == 422
    assert client.get(MOVIES).status_code == 401


def test_preparation_is_idempotent_private_and_bound_to_reserved_input(enabled):
    client, (author, reader, _), _, store, queue = enabled
    job = reserve(client, author)
    assert reserve(client, author)["id"] == job["id"]
    assert client.get(MOVIES + "/" + job["id"], headers=reader).status_code == 404
    assert client.get(MOVIES, headers=reader).json()["items"] == []
    assert client.delete(MOVIES + "/" + job["id"], headers=reader).status_code == 404
    assert input_book(client, author, job)
    assert client.get(BOOK + "/owned", headers=author).json()["items"] == []
    assert client.get(MOVIES, headers=author).json()["items"][0]["inputBook"]
    assert not queue
    with store.transaction() as db:
        assert db.execute("SELECT state FROM journal_movie_jobs").fetchone()[0] == "preparing"


def test_movie_input_is_not_a_share_or_collection_even_for_its_owner(enabled):
    client, (author, _, _), ids, _, _ = enabled
    job = reserve(client, author)
    book = input_book(client, author, job)
    assert send(client, author, ids[1], book).status_code == 403
    assert client.put(BOOK + "/" + book + "/collection", headers=author).status_code == 403
    meta = client.get(BOOK + "/" + book, headers=author).json()
    assert (
        client.post(
            ROOT + "/book-publications/" + book,
            headers=author,
            json={"sha256": meta["sha256"], "consent": True},
        ).status_code
        == 403
    )


def test_cancel_before_or_during_upload_cannot_recreate_inputs_or_delete_ordinary_books(enabled):
    client, (author, _, _), _, store, _ = enabled
    ordinary, _, _ = upload(client, author, reference="ordinary")
    job = reserve(client, author)
    book = input_book(client, author, job, finish=False)
    assert client.delete(MOVIES + "/" + job["id"], headers=author).json() == {"cancelled": True}
    assert client.post(BOOK + "/" + book + "/complete", headers=author).status_code == 404
    blob = prepared_archive()
    response = client.post(
        BOOK,
        headers=author,
        json={
            "reference": job["inputReference"],
            "bytes": len(blob),
            "checksum": b.checksum(blob),
            "allowExport": False,
            "movieInput": True,
        },
    )
    assert response.status_code == 409
    with store.transaction() as db:
        assert db.execute("SELECT count(*) FROM journal_book_chunks WHERE book=?", (book,)).fetchone()[0] == 0
        assert db.execute("SELECT state FROM journal_books WHERE id=?", (ordinary,)).fetchone()[0] == "ready"


def test_attach_is_single_owner_immutable_and_scheduled_once(enabled):
    client, (author, reader, _), _, _, queue = enabled
    job = reserve(client, author)
    book = input_book(client, author, job)
    assert attach(client, reader, job, book).status_code == 404
    ordinary, _, _ = upload(client, author, reference="other")
    assert attach(client, author, job, ordinary).status_code == 409
    assert attach(client, author, job, book).json()["state"] == "queued"
    assert attach(client, author, job, book).json()["state"] == "queued"
    assert queue == [job["id"]]


def test_encoder_completion_integrity_and_success_cleanup(enabled, monkeypatch, tmp_path):
    client, (author, reader, _), _, store, _ = enabled
    job = reserve(client, author)
    book = input_book(client, author, job)
    attach(client, author, job, book)
    content = b"controlled validated encoder output" * 10_000

    def render(settings, document, sources, directory, guard, progress, minimum):
        assert document["pages"][0]["id"] == "first"
        assert next(iter(sources.values())).read_bytes() == b"page-raster-fixture"
        guard()
        progress(0.5)
        output = directory / "journal.mp4"
        output.write_bytes(content)
        return output, {"duration": 5, "width": 64, "height": 64}

    monkeypatch.setattr(m, "render_movie", render)
    client.app.state.journal_movies.run(job["id"])
    result = client.get(MOVIES + "/" + job["id"], headers=author).json()
    assert result["state"] == "ready" and result["progress"] == 100 and result["inputBook"] == ""
    assert result["sha256"] == hashlib.sha256(content).hexdigest()
    parts = []
    for position in range(result["chunks"]):
        part = client.get(MOVIES + "/" + job["id"] + "/chunks/" + str(position), headers=author).json()
        data = base64.b64decode(part["data"])
        assert b.checksum(data) == part["checksum"]
        parts.append(data)
    assert b"".join(parts) == content
    assert client.get(MOVIES + "/" + job["id"] + "/chunks/0", headers=reader).status_code == 404
    with store.transaction() as db:
        assert db.execute("SELECT state FROM journal_books WHERE id=?", (book,)).fetchone()[0] == "withdrawn"
    assert client.delete(MOVIES + "/" + job["id"], headers=author).status_code == 200
    assert client.get(MOVIES + "/" + job["id"] + "/chunks/0", headers=author).status_code == 409


def test_cancel_racing_encoder_commit_never_resurrects_a_result(enabled, monkeypatch):
    client, (author, _, _), _, store, _ = enabled
    job = reserve(client, author)
    book = input_book(client, author, job)
    attach(client, author, job, book)

    def render(settings, document, sources, directory, guard, progress, minimum):
        m.cancel(job["id"], store, client.get(MOVIES + "/capabilities", headers=author).json()["owner"])
        output = directory / "journal.mp4"
        output.write_bytes(b"late output")
        return output, {"duration": 5, "width": 64, "height": 64}

    monkeypatch.setattr(m, "render_movie", render)
    client.app.state.journal_movies.run(job["id"])
    row = client.get(MOVIES + "/" + job["id"], headers=author).json()
    assert row["state"] == "cancelled" and row["bytes"] == 0


def test_failure_leases_retry_limits_and_expiry_preserve_source_books(enabled, monkeypatch):
    client, (author, _, _), _, store, queue = enabled
    ordinary, _, _ = upload(client, author, reference="ordinary")
    job = reserve(client, author)
    book = input_book(client, author, job)
    attach(client, author, job, book)
    with store.transaction() as db:
        db.execute("UPDATE journal_movie_jobs SET lease=?", (time.time() - 30,))
    row = client.get(MOVIES + "/" + job["id"], headers=author).json()
    assert row["state"] == "failed" and row["retryable"] and row["errorCode"] == "INTERRUPTED"
    assert attach(client, author, job, book).status_code == 200
    with store.transaction() as db:
        db.execute("UPDATE journal_movie_jobs SET attempts=3,lease=?", (time.time() - 30,))
    assert not client.get(MOVIES + "/" + job["id"], headers=author).json()["retryable"]
    assert attach(client, author, job, book).status_code == 409
    with store.transaction() as db:
        db.execute("UPDATE journal_movie_jobs SET created='2020-01-01T00:00:00Z'")
    assert client.get(MOVIES + "/" + job["id"], headers=author).status_code == 404
    with store.transaction() as db:
        assert db.execute("SELECT state FROM journal_books WHERE id=?", (book,)).fetchone()[0] == "withdrawn"
        assert db.execute("SELECT state FROM journal_books WHERE id=?", (ordinary,)).fetchone()[0] == "ready"


def test_legacy_upload_retry_hash_ignores_the_new_default_field(enabled):
    client, (author, _, _), _, store, _ = enabled
    blob = archive()
    body = {"reference": "old-retry", "bytes": len(blob), "checksum": b.checksum(blob), "allowExport": False}
    first = client.post(BOOK, headers=author, json=body)
    assert first.status_code == 201
    owner = client.get(MOVIES + "/capabilities", headers=author).json()["owner"]
    from bird_business.community_store import encode

    with store.transaction() as db:
        db.execute(
            "UPDATE journal_books SET fingerprint=? WHERE owner=?",
            (hashlib.sha256(encode(body).encode()).hexdigest(), owner),
        )
    assert (
        client.post(BOOK, headers=author, json={**body, "movieInput": False}).json()["id"]
        == first.json()["id"]
    )


def test_late_worker_from_previous_attempt_cannot_commit_after_a_retry(enabled, monkeypatch):
    client, (author, _, _), _, store, _ = enabled
    job = reserve(client, author)
    book = input_book(client, author, job)
    attach(client, author, job, book)
    with store.transaction() as db:
        old_attempt = db.execute("SELECT runner FROM journal_movie_jobs WHERE id=?", (job["id"],)).fetchone()[
            0
        ]

    def render(settings, document, sources, directory, guard, progress, minimum):
        with store.transaction() as db:
            db.execute("UPDATE journal_movie_jobs SET lease=? WHERE id=?", (time.time() - 30, job["id"]))
        assert client.get(MOVIES + "/" + job["id"], headers=author).json()["retryable"]
        assert attach(client, author, job, book).json()["state"] == "queued"
        output = directory / "late.mp4"
        output.write_bytes(b"from an expired worker")
        return output, {"duration": 5, "width": 64, "height": 64}

    monkeypatch.setattr(m, "render_movie", render)
    client.app.state.journal_movies.run(job["id"], old_attempt)
    with store.transaction() as db:
        row = db.execute(
            "SELECT state,runner,output FROM journal_movie_jobs WHERE id=?", (job["id"],)
        ).fetchone()
        assert row["state"] == "queued" and row["runner"] != old_attempt and row["output"] is None


@pytest.mark.parametrize(
    "error,code,retryable",
    [
        (TimeoutError(), "TIMEOUT", True),
        (m.MovieInvalid("page raster dimensions"), "MOVIE_RASTER", False),
        (m.MovieInvalid("clip outside actual duration"), "MOVIE_INTERVAL", False),
        (m.MovieInvalid("encoder refused input"), "MOVIE_ENCODER", False),
        (m.MovieInvalid("private failure detail"), "INPUT_INVALID", False),
        (OSError("private host pathname"), "UNAVAILABLE", True),
    ],
)
def test_worker_errors_are_bounded_and_keep_inputs_for_explicit_recovery(
    enabled, monkeypatch, error, code, retryable
):
    client, (author, _, _), _, store, _ = enabled
    job = reserve(client, author)
    book = input_book(client, author, job)
    attach(client, author, job, book)

    def render(*args):
        raise error

    monkeypatch.setattr(m, "render_movie", render)
    client.app.state.journal_movies.run(job["id"])
    row = client.get(MOVIES + "/" + job["id"], headers=author).json()
    assert row["state"] == "failed" and row["errorCode"] == code and row["retryable"] == retryable
    assert "private" not in row["message"] and row["inputBook"] == book


def test_two_jobs_share_global_capacity_and_later_retry_does_not_overbook_it(enabled):
    client, (author, reader, stranger), _, store, queue = enabled
    jobs = [reserve(client, user, "job-" + str(i)) for i, user in enumerate((author, reader, stranger))]
    books = [
        input_book(client, user, job) for user, job in zip((author, reader, stranger), jobs, strict=True)
    ]
    assert attach(client, author, jobs[0], books[0]).status_code == 200
    assert attach(client, reader, jobs[1], books[1]).status_code == 200
    assert attach(client, stranger, jobs[2], books[2]).status_code == 429
    assert client.get(MOVIES + "/" + jobs[2]["id"], headers=stranger).json()["inputBook"] == books[2]
    assert len(queue) == 2
    assert client.delete(MOVIES + "/" + jobs[0]["id"], headers=author).status_code == 200
    assert attach(client, stranger, jobs[2], books[2]).status_code == 200
