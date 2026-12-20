import base64
import hashlib

import pytest
from test_journal_sync import archive
from test_private_books import room as room

from bird_business.journal_sync_store import CHUNK

ROOT = "/api/v1/community/account-backup"


@pytest.fixture()
def vault(room):
    client, users, ids, _ = room
    for header, name in zip(users, ids, strict=True):
        header["X-Sync-Owner"] = name
    return client, users


def begin(client, owner, blob, base=""):
    body = {"bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest(), "base": base}
    response = client.post(ROOT, headers=owner, json=body)
    assert response.status_code == 200, response.text
    return ROOT + "/" + response.json()["id"]


def put(client, owner, path, blob):
    for offset in range(0, len(blob), CHUNK):
        data = base64.b64encode(blob[offset : offset + CHUNK]).decode()
        url = f"{path}/part/{offset // CHUNK}"
        assert client.put(url, headers=owner, json={"data": data}).status_code == 200


def test_backups(vault):
    client, (a, b, _) = vault
    blob = archive(size=CHUNK + 27)
    path = begin(client, a, blob)
    assert client.post(path + "/complete", headers=a).status_code == 422
    assert client.get(ROOT, headers=a).json()["items"] == []
    assert client.get(path + "/part/0", headers=a).status_code == 404
    put(client, a, path, blob)
    put(client, a, path, blob)
    assert client.post(path + "/complete", headers=b).status_code == 404
    head = client.post(path + "/complete", headers=a).json()
    assert head["bytes"] == len(blob)
    assert client.get(ROOT, headers=b).json()["items"] == []
    assert client.get(path + "/part/0", headers=b).status_code == 404
    assert client.delete(path, headers=b).status_code == 404
    assert client.get(ROOT, headers={**b, "X-Sync-Owner": a["X-Sync-Owner"]}).status_code == 409
    assert client.get(ROOT).status_code in (401, 403)
    raw = bytearray()
    for i in range(2):
        response = client.get(path + f"/part/{i}", headers=a)
        assert "no-store" in response.headers["cache-control"]
        raw.extend(base64.b64decode(response.json()["data"]))
    assert raw == blob
    assert client.delete(path, headers=a).status_code == 204
    assert client.get(path + "/part/0", headers=a).status_code == 404


def test_conflict_and_history(vault):
    client, (owner, _, _) = vault
    base = ""
    for i in range(3):
        blob = archive(size=31 + i)
        path = begin(client, owner, blob, base)
        put(client, owner, path, blob)
        base = client.post(path + "/complete", headers=owner).json()["id"]
    before = client.get(ROOT, headers=owner).json()["items"]
    assert len(before) == 2 and before[0]["id"] == base
    body = {"bytes": len(blob), "sha256": hashlib.sha256(blob).hexdigest(), "base": ""}
    assert client.post(ROOT, headers=owner, json=body).status_code == 409
    path = begin(client, owner, blob, base)
    put(client, owner, path, blob[:-1] + bytes([blob[-1] ^ 1]))
    assert client.post(path + "/complete", headers=owner).status_code == 422
    assert client.get(ROOT, headers=owner).json()["items"] == before
