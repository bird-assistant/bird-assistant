from io import BytesIO

import pytest
from PIL import Image
from test_post_clips import audio as audio
from test_post_clips import enabled as enabled
from test_post_clips import fake_normalize, submit, upload
from test_post_clips import room as room
from test_private_books import ROOT
from test_public_books import STAFF

from bird_business import post_clips as clips


def photo(client, owner, color="green"):
    output = BytesIO()
    image = Image.new("RGB", (80, 60), color)
    exif = Image.Exif()
    exif[271] = "private camera maker"
    exif[306] = "2026:12:05 07:00:00"
    image.save(output, "JPEG", exif=exif)
    response = client.post(
        ROOT + "/media", headers=owner, files={"file": ("original.jpg", output.getvalue())}
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_owner_can_inspect_normalized_photo_before_publication_without_granting_public_access(enabled):
    client, (owner, reader, _), _, _ = enabled
    key = photo(client, owner)
    path = ROOT + "/media/" + key
    assert client.get(path).status_code == 401
    assert client.get(path, headers=reader).status_code == 404
    response = client.get(path, headers=owner)
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    assert "no-store" in response.headers["cache-control"]
    assert response.headers["vary"] == "Authorization"
    assert response.headers["x-content-type-options"] == "nosniff"
    with Image.open(BytesIO(response.content)) as normalized:
        assert normalized.size == (80, 60)
        assert not normalized.getexif()
    assert b"private camera maker" not in response.content


def test_mixed_post_binds_ordered_photos_and_clip_under_one_review_and_current_access(
    enabled, audio, monkeypatch
):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    client, (owner, reader, _), _, database = enabled
    first, second = photo(client, owner), photo(client, owner, "blue")
    clip = upload(enabled, audio).json()["id"]
    gallery = [{"media": key, "kind": "photo", "label": str(i)} for i, key in enumerate([second, first])]
    prepared, post = submit(enabled, clip, gallery=gallery, share_photo=True)
    display = prepared["display"]["post"]
    assert prepared["photoIds"] == [second, first]
    assert all("media" not in value for value in display["gallery"])
    assert display["media"] is True and display["clip"]["id"] == clip
    assert display["camera"] == {} and display["date"] is None
    assert all(v["camera"] == {} and v["manualCamera"] == {} for v in display["gallery"])
    assert client.get(f"{ROOT}/publications/{post}/photos/0", headers=reader).status_code == 404
    assert client.get(f"{ROOT}/moderation/{post}/clip", headers=STAFF).status_code == 200
    assert client.post(f"{ROOT}/moderation/{post}", headers=STAFF, json={"status": "approved"}).is_success
    public = client.get(f"{ROOT}/publications/{post}", headers=reader).json()
    assert len(public["gallery"]) == 2 and public["clip"]["kind"] == "audio"
    assert all("media" not in value for value in public["gallery"])
    for index, key in enumerate([second, first]):
        normalized = client.get(ROOT + "/media/" + key, headers=owner)
        assert client.get(public["gallery"][index]["image"], headers=reader).content == normalized.content
    with database.transaction() as db:
        assert (
            db.execute("SELECT count(*) FROM publications WHERE preview=?", (prepared["id"],)).fetchone()[0]
            == 1
        )
    assert client.delete(f"{ROOT}/publications/{post}", headers=owner).is_success
    assert client.get(f"{ROOT}/publications/{post}/photos/0", headers=reader).status_code == 404
    assert client.get(f"{ROOT}/publications/{post}/clip", headers=reader).status_code == 404
    assert client.get(ROOT + "/media/" + first, headers=owner).status_code == 200


@pytest.mark.parametrize("change", [{"share_camera": True}, {"share_date": True}, {"share_photo": False}])
def test_mixed_post_cannot_publish_unselected_source_metadata_or_unconsented_photos(
    enabled, audio, monkeypatch, change
):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    client, (owner, _, _), _, _ = enabled
    key, clip = photo(client, owner), upload(enabled, audio).json()["id"]
    result = client.post(
        ROOT + "/previews",
        headers=owner,
        json={
            "clip": clip,
            "clip_consent": True,
            "body": "媒体和照片",
            "channels": ["post"],
            "gallery": [{"media": key}],
            "share_photo": True,
            **change,
        },
    )
    assert result.status_code == 422


def test_mixed_gallery_rechecks_photo_ownership_and_keeps_existing_nine_photo_bound(
    enabled, audio, monkeypatch
):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    client, (owner, reader, _), _, _ = enabled
    key, foreign = photo(client, owner), photo(client, reader, "red")
    clip = upload(enabled, audio).json()["id"]
    base = {"clip": clip, "clip_consent": True, "body": "附带照片", "channels": ["post"], "share_photo": True}
    assert (
        client.post(
            ROOT + "/previews", headers=owner, json={**base, "gallery": [{"media": foreign}]}
        ).status_code
        == 404
    )
    assert (
        client.post(
            ROOT + "/previews", headers=owner, json={**base, "gallery": [{"media": key, "kind": "journal"}]}
        ).status_code
        == 422
    )
    assert (
        client.post(
            ROOT + "/previews", headers=owner, json={**base, "gallery": [{"media": key}] * 10}
        ).status_code
        == 422
    )
    response = client.post(ROOT + "/previews", headers=owner, json={**base, "gallery": [{"media": key}] * 9})
    assert response.is_success and len(response.json()["display"]["post"]["gallery"]) == 9
    capabilities = client.get(ROOT + "/clips/capabilities", headers=owner).json()
    assert capabilities["mixedPhotos"] is True and capabilities["maxPhotos"] == 9
