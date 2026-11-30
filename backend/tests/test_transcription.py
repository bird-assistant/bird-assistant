import base64
import json
import threading
import wave
from io import BytesIO
from urllib.error import HTTPError

import pytest
from fastapi.testclient import TestClient

from bird_business import transcription as speech
from bird_business.app import create_app
from bird_business.config import BusinessSettings
from bird_common.errors import ServiceError

ENDPOINT = "/api/v1/journal/transcriptions"


def audio(seconds=1, channels=1, rate=16000, width=2):
    output = BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setnchannels(channels)
        wav.setsampwidth(width)
        wav.setframerate(rate)
        wav.writeframes(bytes(int(seconds * rate) * channels * width))
    return base64.b64encode(output.getvalue()).decode()


@pytest.fixture
def ready(tmp_path):
    settings = BusinessSettings(
        environment="test",
        database_path=tmp_path / "speech.sqlite",
        api_keys="test",
        mobile_signing_key="a" * 64,
        allow_anonymous=False,
        qwen_api_key="fake-secret",
        qwen_asr_daily_requests=2,
    )
    app = create_app(settings)
    with TestClient(app) as client:
        client.headers["Authorization"] = "Bearer " + app.state.auth.issue("speech-owner")
        calls = []

        def fake(_settings, wav):
            calls.append(wav)
            return "树麻雀和 tree sparrow"

        app.state.transcription_upstream = fake
        yield client, app, calls, settings


def brief(**changes):
    return {"version": 1, "requestId": "voice-1", "wav": audio(), **changes}


def test_explicit_speech_returns_only_text_and_never_creates_a_message_or_publication(ready):
    client, app, calls, _ = ready
    result = client.post(ENDPOINT, json=brief())
    assert result.status_code == 200 and result.headers["cache-control"] == "no-store"
    assert result.json() == {"version": 1, "requestId": "voice-1", "text": "树麻雀和 tree sparrow"}
    assert len(calls) == 1
    with wave.open(BytesIO(calls[0])) as wav:
        assert wav.getframerate() == 16000
    with app.state.community.transaction() as db:
        assert all(
            db.execute("SELECT count(*) FROM " + table).fetchone()[0] == 0
            for table in ["messages", "group_messages", "publications", "sightings"]
        )


@pytest.mark.parametrize(
    "changes",
    [
        {"wav": "https://example.com/audio.wav"},
        {"wav": "invalid-base64"},
        {"wav": audio(0.2)},
        {"wav": audio(31)},
        {"wav": audio(channels=2)},
        {"wav": audio(rate=8000)},
        {"wav": audio(width=1)},
        {"model": "arbitrary"},
        {"requestId": "not/a/key"},
    ],
)
def test_audio_validation_precedes_quota_and_model_work(ready, changes):
    client, _, calls, _ = ready
    assert client.post(ENDPOINT, json=brief(**changes)).status_code == 422
    assert not calls
    assert client.post(ENDPOINT, json=brief()).status_code == 200


def test_authentication_disabled_service_body_bound_and_independent_account_quota(ready):
    client, app, calls, _ = ready
    client.headers.pop("Authorization")
    assert client.post(ENDPOINT, json=brief()).status_code == 401
    client.headers["Authorization"] = "Bearer " + app.state.auth.issue("speech-owner")
    app.state.settings.qwen_asr_model = ""
    assert not client.get("/api/v1/journal/capabilities").json()["asrEnabled"]
    assert client.post(ENDPOINT, json=brief()).json()["error"]["code"] == "NOT_CONFIGURED"
    app.state.settings.qwen_asr_model = "qwen3-asr-flash"
    assert client.post(ENDPOINT, content=b" " * (speech.MAX_BODY + 1)).status_code == 413
    for _ in range(2):
        assert client.post(ENDPOINT, json=brief()).is_success
    assert client.post(ENDPOINT, json=brief()).status_code == 429
    client.headers["Authorization"] = "Bearer " + app.state.auth.issue("second-speech-owner")
    assert client.post(ENDPOINT, json=brief()).is_success
    assert len(calls) == 3
    with app.state.community.transaction() as db:
        assert db.execute("SELECT count(*) FROM sqlite_master WHERE name='writing_usage'").fetchone()[0] == 0


@pytest.mark.parametrize(
    "value,code",
    [
        (" ", "NO_SPEECH"),
        ("x" * 2001, "INVALID_OUTPUT"),
        ("bad\x00text", "INVALID_OUTPUT"),
        (None, "INVALID_OUTPUT"),
    ],
)
def test_empty_oversized_or_malformed_output_is_never_applied(ready, value, code):
    client, app, _, _ = ready
    app.state.transcription_upstream = lambda *_: value
    response = client.post(ENDPOINT, json=brief())
    assert response.json()["error"]["code"] == code


def test_provider_uses_existing_mainland_credential_bounded_wav_and_no_language_lock(monkeypatch):
    payloads = []
    settings = BusinessSettings(qwen_api_key="test-secret")

    class Reply(BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *_):
            self.close()

    class Opener:
        def open(self, request, timeout):
            payloads.append(json.loads(request.data))
            assert request.full_url == settings.qwen_base_url + "/chat/completions"
            assert request.get_header("Authorization") == "Bearer test-secret" and timeout == 20
            return Reply(
                json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": "heard"}}]}).encode()
            )

    monkeypatch.setattr(speech, "build_opener", lambda handler: Opener())
    assert speech.transcribe(settings, speech.clean_wav(audio())) == "heard"
    payload = payloads[0]
    assert payload["model"] == "qwen3-asr-flash" and payload["stream"] is False
    assert payload["asr_options"] == {"enable_itn": True}
    assert payload["messages"][0]["content"][0]["input_audio"]["data"].startswith("data:audio/wav;base64,")


def test_redirects_and_provider_errors_do_not_expose_audio_keys_or_debug(monkeypatch):
    settings = BusinessSettings(qwen_api_key="test-secret")

    class Opener:
        def open(self, *_args, **_kwargs):
            raise HTTPError("https://provider.invalid", 401, "private-debug", {}, None)

    monkeypatch.setattr(speech, "build_opener", lambda _: Opener())
    with pytest.raises(ServiceError) as caught:
        speech.transcribe(settings, b"private-audio")
    assert caught.value.code == "PROVIDER_AUTH" and "private" not in str(caught.value)
    assert speech.NoRedirect().redirect_request(None, None, 302, "", {}, "https://other.invalid") is None


def test_cancelling_a_waiter_does_not_release_a_running_provider_slot(ready, monkeypatch):
    client, app, _, _ = ready
    started, finish, ended = threading.Event(), threading.Event(), threading.Event()

    def blocked(*_):
        started.set()
        assert finish.wait(3)
        ended.set()
        return "late result"

    async def cancel_waiter(task, timeout):
        import asyncio

        await asyncio.to_thread(started.wait, 1)
        raise TimeoutError()

    app.state.transcription_upstream = blocked
    monkeypatch.setattr(speech.asyncio, "wait_for", cancel_waiter)
    try:
        assert client.post(ENDPOINT, json=brief()).status_code == 504
        assert app.state.transcription_slots.acquire(blocking=False)
        assert not app.state.transcription_slots.acquire(blocking=False)
        app.state.transcription_slots.release()
    finally:
        finish.set()
        assert ended.wait(2)
