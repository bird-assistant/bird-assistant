"""Transport provenance is opt-in, account-bound and checked before paid inference."""

import hashlib
from unittest.mock import Mock

import httpx
import pytest
from fastapi.testclient import TestClient
from test_audio_api import MP3_BYTES, FakeRunner, audio_file
from test_photo_analysis import photo_settings
from test_private_books import room as room

from bird_audio.app import create_app as audio_app
from bird_audio.audio import AudioDecoder
from bird_business.config import BusinessSettings
from bird_business.photo_gateway import create_app as gateway_app
from bird_common.evidence import principal_tag
from bird_vision.app import create_app as vision_app

PHOTO = "/api/v1/vision/analyses"
AUDIO = "/api/v1/audio/analyses"
KEY = "e" * 64


def proof(subject, data, reference="encounter-1"):
    return {
        "client_reference": reference,
        "source_sha256": hashlib.sha256(data).hexdigest(),
        "principal_sha256": principal_tag(subject),
    }


def credentials(app):
    token = app.state.auth.issue("evidence-reader")
    subject = "mobile:" + token.split(".")[1]
    return {"Authorization": "Bearer " + token}, subject


@pytest.mark.parametrize("provider", ["vision", "gateway"])
def test_photo_binding_is_additive_and_never_forwarded_as_upstream_proof(provider, jpeg_bytes, tmp_path):
    app = (
        vision_app(photo_settings(allow_anonymous=False, mobile_signing_key=KEY))
        if provider == "vision"
        else gateway_app(
            BusinessSettings(
                environment="test",
                allow_anonymous=False,
                mobile_signing_key=KEY,
                database_path=tmp_path / "photo.db",
            ),
            vendor=Mock(),
        )
    )
    with TestClient(app) as client:
        headers, subject = credentials(app)
        if provider == "gateway":
            app.state.gateway.analyze = Mock(return_value={"state": "unknown"})
        c = client.get(PHOTO, headers=headers)
        assert c.status_code == 200
        assert c.json()["principal_sha256"] == principal_tag(subject)
        assert c.json()["binding"] == "sha256-client-reference"
        assert c.headers["cache-control"] == "private,no-store"
        assert c.headers["vary"] == "Authorization"
        fields = proof(subject, jpeg_bytes)
        response = client.post(
            PHOTO, headers=headers, files={"image": ("bird.jpg", jpeg_bytes, "image/jpeg")}, data=fields
        )
        assert response.status_code == 200, response.text
        assert response.json()["evidence"] == {"version": 1, **fields}
        assert response.headers["cache-control"] == "private,no-store"
        if provider == "gateway":
            assert app.state.gateway.analyze.call_count == 1
            assert not set(fields) & set(app.state.gateway.analyze.call_args.args[2])
        legacy = client.post(
            PHOTO,
            headers=headers,
            files={"image": ("bird.jpg", jpeg_bytes, "image/jpeg")},
            data={"client_reference": "old-caller"},
        )
        assert legacy.status_code == 200
        assert not legacy.json().get("evidence")


@pytest.mark.parametrize("provider", ["vision", "gateway"])
@pytest.mark.parametrize(
    "changed,code,status",
    [
        ("source_sha256", "EVIDENCE_SOURCE_CHANGED", 409),
        ("principal_sha256", "EVIDENCE_ACCOUNT_CHANGED", 409),
        ("client_reference", "EVIDENCE_REFERENCE", 422),
        ("missing_source", "EVIDENCE_DIGEST", 422),
        ("missing_principal", "EVIDENCE_ACCOUNT_CHANGED", 409),
    ],
)
def test_photo_bad_bindings_never_reach_decode_or_inference(
    provider, changed, code, status, jpeg_bytes, tmp_path
):
    app = (
        vision_app(photo_settings(allow_anonymous=False, mobile_signing_key=KEY))
        if provider == "vision"
        else gateway_app(
            BusinessSettings(
                environment="test",
                allow_anonymous=False,
                mobile_signing_key=KEY,
                database_path=tmp_path / "photo.db",
            ),
            vendor=Mock(),
        )
    )
    with TestClient(app) as client:
        headers, subject = credentials(app)
        if provider == "vision":
            spy = app.state.detector.predict = Mock(side_effect=AssertionError("inference must not start"))
        else:
            spy = app.state.gateway.analyze = Mock(
                side_effect=AssertionError("paid inference must not start")
            )
        fields = proof(subject, jpeg_bytes)
        if changed.startswith("missing_"):
            fields.pop("source_sha256" if changed == "missing_source" else "principal_sha256")
        else:
            fields[changed] = "invalid reference!" if changed == "client_reference" else "0" * 64
        r = client.post(
            PHOTO, headers=headers, files={"image": ("bird.jpg", jpeg_bytes, "image/jpeg")}, data=fields
        )
        assert r.status_code == status, r.text
        assert r.json()["error"]["code"] == code
        assert spy.call_count == 0


async def test_audio_binding_and_legacy_reference(audio_settings):
    settings = audio_settings.model_copy(update={"allow_anonymous": False, "mobile_signing_key": KEY})
    runner = FakeRunner()
    app = audio_app(settings, decoder=AudioDecoder(settings, runner=runner, ffmpeg="ffmpeg"))
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c,
    ):
        headers, subject = credentials(app)
        caps = await c.get(AUDIO, headers=headers)
        assert caps.json()["principal_sha256"] == principal_tag(subject)
        assert caps.headers["cache-control"] == "private,no-store"
        fields = proof(subject, MP3_BYTES)
        r = await c.post(AUDIO, headers=headers, files=audio_file(), data=fields)
        assert r.status_code == 200, r.text
        assert r.json()["evidence"] == {"version": 1, **fields}
        assert r.json()["client_reference"] == fields["client_reference"]
        assert r.json()["model"]["details"]["catalog_version"] == "v2026"
        r = await c.post(
            AUDIO, headers=headers, files=audio_file(), data={"client_reference": "legacy-" + "x" * 110}
        )
        assert r.status_code == 200 and r.json()["evidence"] is None
        calls = runner.calls
        r = await c.post(
            AUDIO, headers=headers, files=audio_file(), data={**fields, "source_sha256": "0" * 64}
        )
        assert r.status_code == 409 and runner.calls == calls
        r = await c.post(
            AUDIO, headers=headers, files=audio_file(), data={**fields, "principal_sha256": "0" * 64}
        )
        assert r.status_code == 409 and runner.calls == calls


def test_owner_scope_matches_shared_mobile_identity_and_is_private(room):
    client, users, ids, _ = room
    path = "/api/v1/community/encounters/capabilities"
    assert client.get(path).status_code == 401
    values = [client.get(path, headers=h) for h in users]
    assert [r.json()["owner"] for r in values] == list(ids)
    assert len({r.json()["principal_sha256"] for r in values}) == 3
    for r in values:
        assert r.headers["cache-control"] == "private,no-store"
        assert r.json()["automaticSpeciesConfirmation"] is False
        assert r.json()["audioScope"] == "encounter"


def test_anonymous_model_demo_still_works_but_cannot_claim_account_bound_evidence(jpeg_bytes):
    with TestClient(vision_app(photo_settings())) as client:
        assert client.get(PHOTO).status_code == 401
        r = client.post(PHOTO, files={"image": ("bird.jpg", jpeg_bytes, "image/jpeg")})
        assert r.status_code == 200
        r = client.post(
            PHOTO,
            files={"image": ("bird.jpg", jpeg_bytes, "image/jpeg")},
            data=proof("anonymous", jpeg_bytes),
        )
        assert r.status_code == 401
