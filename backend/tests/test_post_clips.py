import json
import shutil
import subprocess
import wave
from io import BytesIO

import pytest
import test_private_books as private
from test_private_books import ROOT
from test_public_books import STAFF

from bird_business import post_clips as clips
from bird_common.errors import ServiceError

room = private.room


@pytest.fixture
def audio():
    output = BytesIO()
    with wave.open(output, "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(8000)
        file.writeframes(b"\0\0" * 8000)
    return output.getvalue()


@pytest.fixture
def enabled(room, monkeypatch):
    client, users, ids, database = room
    client.app.state.settings.post_clips_enabled = True
    # Policy tests isolate optional codec tools; the real-codec test checks installed binaries separately.
    monkeypatch.setattr(clips, "enabled", lambda settings: bool(settings.post_clips_enabled))
    return room


def upload(room, audio, kind="audio"):
    client, (author, _, _), _, _ = room
    return client.post(
        ROOT + "/clips/" + kind, headers=author, files={"file": ("test.wav", audio, "audio/wav")}
    )


def submit(room, clip, **changes):
    client, (author, _, _), _, _ = room
    result = client.post(
        ROOT + "/previews",
        headers=author,
        json={
            "clip": clip,
            "clip_consent": True,
            "body": "今天听到的声音，想请鸟友一起辨认。",
            "channels": ["post"],
            **changes,
        },
    )
    assert result.status_code == 200, result.text
    response = client.post(ROOT + "/publications", headers=author, json={"preview": result.json()["id"]})
    assert response.status_code == 201, response.text
    return result.json(), response.json()["items"][0]["id"]


def fake_normalize(settings, data, kind):
    import hashlib

    return (
        b"clean-m4a",
        b"",
        {
            "kind": kind,
            "duration": 1,
            "bytes": 9,
            "width": 0,
            "height": 0,
            "sha256": hashlib.sha256(b"clean-m4a").hexdigest(),
        },
    )


def test_clips_are_disabled_without_runtime_activation_and_authentication(room, audio):
    client, (author, _, _), _, _ = room
    assert client.get(ROOT + "/clips/capabilities").status_code == 401
    assert client.get(ROOT + "/clips/capabilities", headers=author).json()["enabled"] is False
    assert upload(room, audio).status_code == 503


def test_clip_moderation_owner_binding_ranges_blocks_and_withdrawal(enabled, audio, monkeypatch):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    client, (author, reader, stranger), ids, database = enabled
    result = upload(enabled, audio)
    assert result.status_code == 201, result.text
    clip = result.json()["id"]
    assert upload(enabled, audio).json()["id"] == clip
    bad = client.post(
        ROOT + "/previews",
        headers=reader,
        json={"clip": clip, "clip_consent": True, "body": "引用别人的上传", "channels": ["post"]},
    )
    assert bad.status_code == 404
    preview, post = submit(enabled, clip)
    assert client.get(f"{ROOT}/publications/{post}/clip", headers=reader).status_code == 404
    assert client.get(f"{ROOT}/moderation/{post}/clip", headers=reader).status_code == 403
    reviewed = client.get(f"{ROOT}/moderation/{post}/clip", headers=STAFF)
    assert reviewed.content == b"clean-m4a" and reviewed.headers["cache-control"] == "private, no-store"
    assert (
        client.post(f"{ROOT}/moderation/{post}", headers=STAFF, json={"status": "approved"}).status_code
        == 200
    )
    meta = client.get(f"{ROOT}/publications/{post}", headers=reader).json()["clip"]
    assert meta["path"] == f"{ROOT}/publications/{post}/clip" and "id" not in meta and "sha256" not in meta
    assert client.get(meta["path"]).status_code == 401
    assert client.get(meta["path"], headers={**reader, "Range": "bytes=1-3"}).content == b"lea"
    assert client.get(meta["path"], headers={**reader, "Range": "bytes=-2"}).content == b"4a"
    for value in ["bytes=100-101", "bytes=1-0", "bytes=0-1,4-5", "bytes=-0", "bytes=" + "9" * 5000 + "-"]:
        assert client.get(meta["path"], headers={**reader, "Range": value}).status_code == 416
    with database.transaction() as db:
        db.execute("INSERT INTO blocks VALUES(?,?)", (ids[1], ids[0]))
    assert client.get(meta["path"], headers=reader).status_code == 404
    assert client.get(meta["path"], headers=stranger).content == b"clean-m4a"
    assert client.delete(f"{ROOT}/publications/{post}", headers=author).status_code == 204
    assert client.get(meta["path"], headers=stranger).status_code == 404
    assert client.get(f"{ROOT}/moderation/{post}/clip", headers=STAFF).status_code == 404
    again = client.post(ROOT + "/publications", headers=author, json={"preview": preview["id"]})
    assert again.json()["items"][0]["id"] == post


@pytest.mark.parametrize(
    "changes",
    [
        {"clip_consent": False},
        {"channels": ["map"]},
        {"gallery": [{"media": "photo"}]},
        {"book": "book_other"},
        {"media": "photo"},
        {"external": "external"},
        {"sighting": "private"},
    ],
)
def test_clip_preview_requires_consent_and_cannot_masquerade_as_another_attachment(
    enabled, audio, monkeypatch, changes
):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    client, (author, _, _), _, _ = enabled
    clip = upload(enabled, audio).json()["id"]
    response = client.post(
        ROOT + "/previews",
        headers=author,
        json={"clip": clip, "clip_consent": True, "body": "媒体帖", "channels": ["post"], **changes},
    )
    assert response.status_code == 422


def test_changed_upload_is_rechecked_before_submit_and_moderation(enabled, audio, monkeypatch):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    client, (author, _, _), _, database = enabled
    clip = upload(enabled, audio).json()["id"]
    prepared, post = submit(enabled, clip)
    other = client.post(
        ROOT + "/previews",
        headers=author,
        json={"clip": clip, "clip_consent": True, "body": "另一份介绍", "channels": ["post"]},
    ).json()
    with database.transaction() as db:
        row = db.execute("SELECT metadata FROM forum_clips WHERE id=?", (clip,)).fetchone()
        meta = json.loads(row[0])
        meta["duration"] = 2
        db.execute("UPDATE forum_clips SET metadata=? WHERE id=?", (json.dumps(meta), clip))
    assert (
        client.post(ROOT + "/publications", headers=author, json={"preview": other["id"]}).status_code == 409
    )
    assert (
        client.post(f"{ROOT}/moderation/{post}", headers=STAFF, json={"status": "approved"}).status_code
        == 409
    )


def test_failed_normalization_and_quota_never_create_a_publication(enabled, audio, monkeypatch):
    def fail(*args):
        raise ServiceError("CLIP_INVALID", "invalid clip", 422)

    monkeypatch.setattr(clips, "normalize", fail)
    assert upload(enabled, audio).status_code == 422
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    monkeypatch.setattr(clips, "OWNER_BYTES", 4)
    assert upload(enabled, audio).status_code == 409
    with enabled[3].transaction() as db:
        assert db.execute("SELECT count(*) FROM forum_clips").fetchone()[0] == 0
        assert db.execute("SELECT count(*) FROM publications").fetchone()[0] == 0


def test_real_ffmpeg_audio_and_video_normalization(enabled, audio, tmp_path):
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        pytest.skip("real codec runtime unavailable; configuration remains disabled")
    result = upload(enabled, audio)
    assert result.status_code == 201, result.text
    assert 0.9 < result.json()["duration"] < 1.2
    settings = enabled[0].app.state.settings
    with pytest.raises(ServiceError):
        clips.normalize(settings, b"not a real media file", "audio")
    path = tmp_path / "input.mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "color=c=green:s=160x120:r=10:d=1",
            "-metadata",
            "location=+39.9+116.3/",
            "-c:v",
            "libx264",
            "-threads",
            "1",
            str(path),
        ],
        check=True,
    )
    video = upload(enabled, path.read_bytes(), "video")
    assert video.status_code == 201, video.text
    assert video.json()["width"] > 0 and video.json()["height"] > 0
    _, post = submit(enabled, video.json()["id"])
    cover = enabled[0].get(f"{ROOT}/moderation/{post}/clip/poster", headers=STAFF)
    assert cover.status_code == 200 and cover.content[:2] == b"\xff\xd8"
    with enabled[3].transaction() as db:
        raw = db.execute("SELECT data FROM forum_clips WHERE id=?", (video.json()["id"],)).fetchone()[0]
    assert b"+39.9+116.3/" not in raw
    # A syntactically valid, overlong original is rejected rather than silently trimmed.
    long = BytesIO()
    with wave.open(long, "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(8000)
        f.writeframes(b"\0\0" * 8000 * 61)
    assert upload(enabled, long.getvalue()).status_code == 422


def test_online_clip_cleanup_preserves_in_use_previews_and_other_owners(enabled, audio, monkeypatch):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    client, (author, reader, _), _, database = enabled
    clip = upload(enabled, audio).json()["id"]
    assert client.get(ROOT + "/clips/owned", headers=author).json()["items"][0]["canDelete"]
    assert client.delete(ROOT + "/clips/" + clip, headers=reader).status_code == 404
    prepared, post = submit(enabled, clip)
    assert client.delete(ROOT + "/clips/" + clip, headers=author).status_code == 409
    assert (
        client.post(ROOT + "/moderation/" + post, headers=STAFF, json={"status": "approved"}).status_code
        == 200
    )
    assert client.get(ROOT + "/moderation/" + post + "/clip", headers=STAFF).status_code == 200
    assert client.delete(ROOT + "/publications/" + post, headers=author).status_code == 204
    assert client.get(ROOT + "/clips/owned", headers=author).json()["items"][0]["canDelete"]
    assert client.delete(ROOT + "/clips/" + clip, headers=author).json() == {"removed": True}
    assert client.get(ROOT + "/clips/owned", headers=author).json()["items"] == []
    # Consumed preview acknowledgement survives removal of its no-longer-online copy.
    again = client.post(ROOT + "/publications", headers=author, json={"preview": prepared["id"]})
    assert again.json()["items"][0]["id"] == post


def test_unused_live_preview_blocks_clip_cleanup_until_expiry(enabled, audio, monkeypatch):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    client, (author, _, _), _, database = enabled
    clip = upload(enabled, audio).json()["id"]
    prepared = client.post(
        ROOT + "/previews",
        headers=author,
        json={"clip": clip, "clip_consent": True, "body": "声音预览", "channels": ["post"]},
    ).json()
    assert client.delete(ROOT + "/clips/" + clip, headers=author).status_code == 409
    with database.transaction() as db:
        db.execute("UPDATE previews SET created='2020-01-01T00:00:00+00:00' WHERE id=?", (prepared["id"],))
    assert client.delete(ROOT + "/clips/" + clip, headers=author).status_code == 200
    assert (
        client.post(ROOT + "/publications", headers=author, json={"preview": prepared["id"]}).status_code
        == 409
    )


def test_capability_refuses_a_runtime_without_the_required_encoders(room, monkeypatch):
    client, (author, _, _), _, _ = room
    client.app.state.settings.post_clips_enabled = True
    monkeypatch.setattr(clips, "encoders_available", lambda *_: False)
    assert client.get(ROOT + "/clips/capabilities", headers=author).json()["enabled"] is False
    assert client.get(ROOT + "/capabilities", headers=author).json()["postClips"] == 0


def test_author_can_preview_the_exact_normalized_copy_without_publishing(enabled, audio, monkeypatch):
    monkeypatch.setattr(clips, "normalize", fake_normalize)
    client, (author, other, _), _, database = enabled
    uploaded = upload(enabled, audio).json()
    key = uploaded["id"]
    metadata = ROOT + "/clips/" + key + "/metadata"
    media = ROOT + "/clips/" + key + "/media"
    assert client.get(metadata).status_code == 401
    assert client.get(media).status_code == 401
    assert client.get(metadata, headers=other).status_code == 404
    assert client.get(media, headers=other).status_code == 404
    info = client.get(metadata, headers=author)
    assert info.json() == {**uploaded, "path": media}
    assert info.headers["cache-control"] == "private, no-store"
    copy = client.get(media, headers=author)
    assert copy.content == b"clean-m4a"
    assert copy.headers["cache-control"] == "private, no-store"
    assert client.get(media, headers={**author, "Range": "bytes=0-3"}).content == b"clea"
    client.app.state.settings.post_clips_enabled = False
    assert client.get(media, headers=author).content == copy.content
    with database.transaction() as db:
        assert db.execute("SELECT count(*) FROM publications").fetchone()[0] == 0
        db.execute("UPDATE forum_clips SET data=? WHERE id=?", (b"corrupted", key))
    assert client.get(media, headers=author).status_code == 409
