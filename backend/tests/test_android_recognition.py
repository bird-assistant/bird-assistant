import hashlib
import io
import wave

import pytest
from test_android_link import ROOT, SESSION, pair
from test_android_link import devices as devices

from bird_business import android_recognition as bridge
from bird_common.evidence import capabilities

BASE = ROOT + "android/recognition/"


def tone():
    out = io.BytesIO()
    with wave.open(out, "wb") as wav:
        wav.setparams((1, 2, 48000, 0, "NONE", ""))
        wav.writeframes(b"\0\0" * 48000)
    return out.getvalue()


@pytest.mark.parametrize("kind", ["photo", "audio"])
def test_bound_recognition(devices, monkeypatch, kind):
    client, owner, second, store = devices
    path = BASE + kind
    state = client.app.state
    device = pair(client, owner)
    assert client.get(path, headers=device).status_code == 503
    state.settings.android_recognition = True
    assert client.get(path, headers=owner).status_code == 403
    assert client.get(BASE + "video", headers=device).status_code == 403
    data = tone() if kind == "audio" else b"\xff\xd8\xffphoto"
    action = "success"
    calls = []

    def analyze(mode, token, binding=None, body=None):
        assert mode in bridge.PROVIDERS and token.startswith("bv1.")
        user = state.auth._verify(token).subject
        if binding is None:
            return capabilities(user, mode, 12345678)
        assert mode == kind
        calls.append(mode)
        assert body == data
        assert user == state.auth._verify(owner["Authorization"].split()[1]).subject
        proof = binding.model_dump()
        if action == "wrong":
            proof["client_reference"] = "old"
        if action == "revoke":
            with store.transaction() as db:
                db.execute("UPDATE android_link SET ticket=NULL")
        entry = dict(
            scientific_name="Pica pica",
            score=0.85,
            score_type="birdnet_confidence" if mode == "audio" else "relative_similarity",
        )
        item = dict(state="candidate", candidates=[entry])
        return dict(
            **item,
            evidence=proof,
            model=dict(name="test", ready=True, backend="cpu", details={"secret": 1}),
            analysis_id="probe",
            audio=dict(duration_seconds=1),
            subjects=[dict(**item, bbox=dict(x1=0, y1=0, x2=1, y2=1))],
        )

    monkeypatch.setattr(bridge, "provider", analyze)
    caps = client.get(path, headers=device).json()
    assert caps["maxBytes"] == bridge.MAX_BYTES
    headers = {
        **device,
        "Content-Type": bridge.PROVIDERS[kind][2],
        "X-Source-Consent": "selected-" + kind,
        "X-Client-Reference": "one",
        "X-Source-SHA256": hashlib.sha256(data).hexdigest(),
        "X-Principal-SHA256": caps["principal_sha256"],
    }

    def send(content=data, **extra):
        return client.post(path, headers={**headers, **extra}, content=content)

    assert send(**{"X-Source-Consent": ""}).status_code == 422
    assert send(data + b"xx").status_code in (422, 409)
    assert send(**{"X-Source-SHA256": "0" * 64}).status_code == 409
    assert send(**pair(client, second)).status_code == 409
    assert not calls
    result = send()
    assert (
        result.status_code == 200
        and "secret" not in result.text
        and "no-store" in result.headers["cache-control"]
    )
    assert result.json()["candidates"][0]["latin"] == "Pica pica"
    assert send(**{"Content-Type": bridge.PROVIDERS[kind][2] + "; charset=binary"}).status_code == 200
    overview = state.recognition.overview(state)
    assert overview["enabled"] is True
    assert overview[kind]["ready"] is True
    assert overview[kind]["completed"] == 2
    action = "wrong"
    assert send().status_code == 502
    action = "revoke"
    assert send().status_code == 401
    assert not state.recognition.active
    assert client.get(path, headers=device).status_code == 401
    assert client.delete(SESSION, headers=device).status_code == 200


def test_audio_wav_validation_and_timeout_status(devices, monkeypatch):
    client, owner, _, _ = devices
    state = client.app.state
    state.settings.android_recognition = True
    device = pair(client, owner)

    def timeout_provider(mode, token, binding=None, body=None):
        user = state.auth._verify(token).subject
        if binding is None:
            return capabilities(user, mode, bridge.MAX_BYTES)
        raise bridge.ServiceError("INFERENCE_FAILED", "timeout", 504)

    monkeypatch.setattr(bridge, "provider", timeout_provider)
    caps = client.get(BASE + "audio", headers=device).json()
    # Short WAV (< 1s) must be rejected before calling upstream
    short_out = io.BytesIO()
    with wave.open(short_out, "wb") as wav:
        wav.setparams((1, 2, 48000, 0, "NONE", ""))
        wav.writeframes(b"\0\0" * 12000)
    short_wav = short_out.getvalue()
    short_headers = {
        **device,
        "Content-Type": "audio/wav",
        "X-Source-Consent": "selected-audio",
        "X-Client-Reference": "short1",
        "X-Source-SHA256": hashlib.sha256(short_wav).hexdigest(),
        "X-Principal-SHA256": caps["principal_sha256"],
    }
    assert client.post(BASE + "audio", headers=short_headers, content=short_wav).status_code == 422

    # Valid 1s WAV propagates upstream 504 and frees concurrency slot
    valid_wav = tone()
    valid_headers = {
        **device,
        "Content-Type": "audio/wav",
        "X-Source-Consent": "selected-audio",
        "X-Client-Reference": "valid1",
        "X-Source-SHA256": hashlib.sha256(valid_wav).hexdigest(),
        "X-Principal-SHA256": caps["principal_sha256"],
    }
    assert client.post(BASE + "audio", headers=valid_headers, content=valid_wav).status_code == 504
    assert not state.recognition.active
    assert state.recognition.stats["audio"]["lastStatus"] == 504
