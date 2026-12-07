import base64
import copy
import hashlib
import json
import struct
from concurrent.futures import ThreadPoolExecutor

import pytest
from test_private_books import room as room

from bird_business import journal_sync_store as s

ROOT = "/api/v1/community/journal-sync"


@pytest.fixture(autouse=True)
def bind_accounts(room):
    _, users, ids, _ = room
    for user, identifier in zip(users, ids, strict=True):
        user["X-Sync-Owner"] = identifier


def archive(change=None, size=16):
    doc = {
        "version": 1,
        "id": "original",
        "title": "可编辑的观察",
        "elements": [{"id": "photo", "type": "photo", "src": "bird-backup:media-0"}],
        "strokes": [],
    }
    past = copy.deepcopy(doc)
    past["title"] = "撤销前"
    doc["editHistory"] = {
        "version": 1,
        "past": [{"document": past, "selected": ""}],
        "future": [],
        "selected": "",
    }
    meta = {
        "kind": "bird-assistant-local-backup",
        "version": 3,
        "created": "2026-12-07T00:00:00Z",
        "places": [],
        "journals": [doc],
        "media": [{"id": "media-0", "size": size, "extension": ".jpg"}],
    }
    if change:
        change(meta)
    raw = json.dumps(meta, separators=(",", ":"), ensure_ascii=False).encode()
    image = b"x" * size
    return (
        b"BIRDBK01"
        + struct.pack("<I", len(raw))
        + raw
        + struct.pack("<I", s.checksum(raw))
        + image
        + struct.pack("<I", s.checksum(image))
    )


def start(client, author, data, reference="original-1", document=None, revision=0):
    return client.post(
        ROOT + "/uploads",
        headers=author,
        json={
            "reference": reference,
            "document": document,
            "expectedRevision": revision,
            "bytes": len(data),
            "checksum": s.checksum(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        },
    )


def stage(client, author, data=None, **kwargs):
    data = data or archive()
    reply = start(client, author, data, **kwargs)
    assert reply.status_code == 201, reply.text
    upload = reply.json()
    for position, offset in enumerate(range(0, len(data), s.CHUNK)):
        part = data[offset : offset + s.CHUNK]
        result = client.put(
            ROOT + f"/uploads/{upload['id']}/chunks/{position}",
            headers=author,
            json={"data": base64.b64encode(part).decode(), "checksum": s.checksum(part)},
        )
        assert result.status_code == 200, result.text
    return upload, data


def finish(client, author, upload):
    return client.post(ROOT + f"/uploads/{upload['id']}/complete", headers=author)


def test_byte_exact_originals_history_account_isolation_and_private_cache(room):
    client, (author, reader, _), ids, _store = room
    assert client.get(ROOT + "/capabilities").status_code == 401
    assert client.get(ROOT + "/capabilities", headers=author).json()["editableOriginals"]
    staged, data = stage(client, author, archive(size=s.CHUNK + 64))
    done = finish(client, author, staged)
    assert done.status_code == 200, done.text
    row = done.json()
    assert row["revision"] == 1 and row["title"] == "可编辑的观察" and row["media"] == 1
    assert "no-store" in done.headers["cache-control"]
    assert finish(client, author, staged).json() == row
    downloaded = b"".join(
        base64.b64decode(client.get(ROOT + f"/uploads/{row['id']}/chunks/{i}", headers=author).json()["data"])
        for i in range(row["chunks"])
    )
    assert downloaded == data
    for path in [f"/{row['document']}", f"/{row['document']}/versions", f"/uploads/{row['id']}/chunks/0"]:
        assert client.get(ROOT + path, headers=reader).status_code == 404
    wrong = {**author, "X-Sync-Owner": ids[1]}
    assert client.get(ROOT, headers=wrong).status_code == 409
    assert start(client, wrong, archive()).status_code == 409
    assert start(client, {"Authorization": author["Authorization"]}, archive()).status_code == 409
    assert client.get(ROOT, headers=reader).json()["items"] == []
    assert len(client.get(ROOT, headers=author).json()["items"]) == 1


def test_revision_race_retains_both_and_fork_can_preserve_loser(room):
    client, (author, _, _), _, _store = room
    one, _ = stage(client, author)
    document = finish(client, author, one).json()["document"]
    left, _ = stage(client, author, reference="left", document=document, revision=1)
    right, blob = stage(client, author, reference="right", document=document, revision=1)
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda upload: finish(client, author, upload), [left, right]))
    assert sorted(r.status_code for r in results) == [200, 409]
    winner = next(r.json() for r in results if r.status_code == 200)
    loser = right if winner["id"] == left["id"] else left
    assert client.get(ROOT + "/uploads/" + loser["id"], headers=author).json()["state"] == "staging"
    fork, _ = stage(client, author, blob, reference="fork-copy")
    assert finish(client, author, fork).status_code == 200
    assert len(client.get(ROOT, headers=author).json()["items"]) == 2


@pytest.mark.parametrize(
    "change",
    [
        lambda m: m["places"].append({"private": "location"}),
        lambda m: m.update(notes=[{"private": "note"}]),
        lambda m: m.update(folders=[{"private": "folder"}]),
        lambda m: m["journals"].append(copy.deepcopy(m["journals"][0])),
        lambda m: m.update(credentials="unexpected"),
        lambda m: m["journals"][0]["elements"][0].update(src="https://external.example/private.jpg"),
        lambda m: m["media"].append({"id": "media-1", "size": 1, "extension": ".jpg"}),
        lambda m: m["journals"][0].update(version=2, pages=[]),
        lambda m: m["journals"][0]["editHistory"]["past"][0]["document"].update(editHistory={}),
    ],
)
def test_wrong_scope_and_damaged_models_are_never_committed(room, change):
    client, (author, _, _), _, _store = room
    upload, _ = stage(client, author, archive(change))
    response = finish(client, author, upload)
    assert response.status_code == 422, response.text
    assert client.get(ROOT, headers=author).json()["items"] == []


def test_chunk_retries_immutability_order_and_full_digest(room):
    client, (author, _, _), _, _store = room
    data = archive(size=s.CHUNK + 1)
    upload = start(client, author, data).json()
    route = ROOT + f"/uploads/{upload['id']}/chunks/0"
    part = data[: s.CHUNK]
    body = {"data": base64.b64encode(part).decode(), "checksum": s.checksum(part)}
    assert finish(client, author, upload).status_code == 409
    assert client.put(route, headers=author, json=body).status_code == 200
    assert client.put(route, headers=author, json=body).status_code == 200
    changed = bytes([part[0] ^ 1]) + part[1:]
    assert (
        client.put(
            route,
            headers=author,
            json={"data": base64.b64encode(changed).decode(), "checksum": s.checksum(changed)},
        ).status_code
        == 409
    )
    assert start(client, author, data).json()["id"] == upload["id"]
    assert start(client, author, archive()).status_code == 409
    invalid = {"data": "!!!!", "checksum": 0}
    assert client.put(route, headers=author, json=invalid).status_code == 422


def test_tombstones_prevent_stale_resurrection_and_clear_originals(room):
    client, (author, _, _), _, store = room
    first, _ = stage(client, author)
    row = finish(client, author, first).json()
    stale, _ = stage(client, author, reference="stale", document=row["document"], revision=1)
    route = ROOT + "/" + row["document"]
    for _ in range(2):
        assert (
            client.request("DELETE", route, headers=author, json={"expectedRevision": 1}).status_code == 200
        )
    assert finish(client, author, stale).status_code == 409
    assert client.get(ROOT + f"/uploads/{row['id']}/chunks/0", headers=author).status_code == 404
    with store.transaction() as db:
        assert db.execute("SELECT count(*) FROM journal_sync_chunks").fetchone()[0] == 0


def test_retention_expiry_and_abort_receipt(room):
    client, (author, _, _), _, store = room
    first, _ = stage(client, author)
    one = finish(client, author, first).json()
    previous = one
    for i in (2, 3):
        upload, _ = stage(
            client, author, reference="revision-" + str(i), document=one["document"], revision=i - 1
        )
        previous = finish(client, author, upload).json()
    versions = client.get(ROOT + f"/{one['document']}/versions", headers=author).json()["items"]
    assert [v["revision"] for v in versions] == [3, 2]
    assert client.get(ROOT + f"/uploads/{one['id']}/chunks/0", headers=author).status_code == 404
    assert client.delete(ROOT + "/uploads/" + previous["id"], headers=author).status_code == 409
    pending, _ = stage(client, author, reference="expires")
    with store.transaction() as db:
        db.execute(
            "UPDATE journal_sync_uploads SET created='2000-01-01T00:00:00Z' WHERE id=?", (pending["id"],)
        )
    assert client.get(ROOT + "/uploads/" + pending["id"], headers=author).json()["state"] == "expired"
    assert finish(client, author, pending).status_code == 409
    assert client.delete(ROOT + "/uploads/" + pending["id"], headers=author).status_code == 200
    with store.transaction() as db:
        assert (
            db.execute(
                "SELECT count(*) FROM journal_sync_chunks WHERE upload=?", (pending["id"],)
            ).fetchone()[0]
            == 0
        )


def test_wrong_account_cannot_commit_delete_or_abort_and_quota_is_atomic(room, monkeypatch):
    client, (author, reader, _), ids, _store = room
    pending, _ = stage(client, author)
    wrong = {**reader, "X-Sync-Owner": ids[0]}
    assert finish(client, wrong, pending).status_code == 409
    assert client.delete(ROOT + "/uploads/" + pending["id"], headers=wrong).status_code == 409
    monkeypatch.setattr(s, "OWNER_BYTES", 1)
    assert start(client, author, archive(), reference="quota").status_code == 429
    assert finish(client, author, pending).status_code == 200


def test_background_originals_and_pages_remain_editable_in_the_private_archive(room):
    client, (author, _, _), _, _store = room

    def multipage(meta):
        document = meta["journals"][0]
        page = {
            "id": "page-one",
            "elements": copy.deepcopy(document["elements"]),
            "backgroundImage": {"src": "bird-backup:media-0"},
        }
        document.update(version=2, pages=[page], backgroundImage={"src": "bird-backup:media-0"})

    pending, blob = stage(client, author, archive(multipage))
    done = finish(client, author, pending)
    assert done.status_code == 200, done.text
    assert done.json()["pages"] == 1
    assert (
        base64.b64decode(
            client.get(ROOT + f"/uploads/{pending['id']}/chunks/0", headers=author).json()["data"]
        )
        == blob
    )


@pytest.mark.parametrize("position", [12, -5])
def test_metadata_and_original_frame_corruption_fail_even_with_matching_transport_sha(room, position):
    client, (author, _, _), _, _store = room
    damaged = bytearray(archive())
    damaged[position] ^= 1
    pending, _ = stage(client, author, bytes(damaged))
    assert finish(client, author, pending).status_code == 422
    assert client.get(ROOT, headers=author).json()["items"] == []
