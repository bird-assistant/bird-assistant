from __future__ import annotations

import json
from io import BytesIO

import pytest
from fastapi.testclient import TestClient

from bird_business import note_answers
from bird_business.app import create_app
from bird_business.config import BusinessSettings
from bird_common.errors import ServiceError

URL = "/api/v1/journal/note-answers"


def brief(**changes):
    return {
        "version": 1,
        "requestId": "note-question-1",
        "question": "哪些信息仍不确定？",
        "sources": [{"id": "n1", "title": "Lake walk", "text": "清晨看到一只鸟停在树枝上，鸟种仍不确定。"}],
        **changes,
    }


def answer(**changes):
    return {
        "answer": "鸟种尚未确定，可以补充可核对的观察细节。",
        "citations": [{"sourceId": "n1", "quote": "鸟种仍不确定"}],
        "insufficient": False,
        "warnings": [],
        **changes,
    }


@pytest.fixture
def setup(tmp_path):
    settings = BusinessSettings(
        environment="test",
        database_path=tmp_path / "notes.db",
        api_keys="server-test",
        allow_anonymous=False,
        mobile_signing_key="a" * 64,
        qwen_api_key="offline-provider-test",
        qwen_daily_requests=2,
    )
    app = create_app(settings)
    with TestClient(app) as client:
        client.headers["Authorization"] = "Bearer " + app.state.auth.issue("wx:test:notes")
        calls = []

        def fake(_settings, request):
            calls.append(request)
            return answer()

        app.state.note_answers_upstream = fake
        yield client, app, calls, settings


def test_selected_notes_use_existing_identity_and_return_only_validated_citations(setup):
    client, app, calls, _ = setup
    response = client.post(URL, json=brief())
    assert response.status_code == 200
    assert response.json() == {"version": 1, "requestId": "note-question-1", **answer()}
    assert response.headers["cache-control"] == "private, no-store"
    assert len(calls) == 1 and calls[0].sources[0].id == "n1"
    assert client.get("/api/v1/journal/capabilities").json()["notesAssistanceVersion"] == 1
    assert app.state.community.db.execute("SELECT count(*) FROM publications").fetchone()[0] == 0
    tables = app.state.community.db.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
    assert not any("note_answer" in row[0] or "note_question" in row[0] for row in tables)


@pytest.mark.parametrize(
    "changes",
    [
        {"sources": []},
        {"sources": [brief()["sources"][0]] * 2},
        {"sources": [{"id": "n4", "title": "Unknown", "text": "unknown source"}]},
        {"sources": [{"id": "n1", "title": "", "text": " "}]},
        {"sources": [{"id": "n1", "title": "", "text": "x" * 1601}]},
        {"sources": [{**brief()["sources"][0], "location": {"latitude": 40}}]},
        {"question": " "},
        {"question": "q" * 601},
        {"requestId": "../file"},
        {"images": ["https://example.com/private"]},
        {"history": [{"secret": "unselected context"}]},
        {"version": True},
    ],
)
def test_invalid_excerpts_and_implicit_extra_context_never_call_provider_or_consume_quota(setup, changes):
    client, app, calls, _ = setup
    assert client.post(URL, json=brief(**changes)).status_code == 422
    assert not calls
    assert app.state.community.db.execute("SELECT count(*) FROM publications").fetchone()[0] == 0


@pytest.mark.parametrize(
    "value",
    [
        answer(citations=[]),
        answer(citations=[{"sourceId": "n2", "quote": "鸟种仍不确定"}]),
        answer(citations=[{"sourceId": "n1", "quote": "确定是一只白鹭"}]),
        answer(citations=[{"sourceId": "n1", "quote": "鸟"}]),
        answer(citations=[{"sourceId": "n1", "quote": "鸟种仍不确定"}] * 2),
        answer(answer=" "),
        answer(answer="x" * 1201),
        answer(warnings=["x" * 161]),
        answer(insufficient="false"),
        {**answer(), "url": "https://invented.example"},
    ],
)
def test_unsupported_model_output_is_rejected_without_echoing_it(setup, value):
    client, app, _, _ = setup
    app.state.note_answers_upstream = lambda *_: value
    response = client.post(URL, json=brief())
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "INVALID_OUTPUT"
    assert "invented.example" not in response.text
    assert app.state.writing_slots.acquire(False) and app.state.writing_slots.acquire(False)
    app.state.writing_slots.release()
    app.state.writing_slots.release()


def test_insufficient_evidence_can_return_an_honest_uncited_answer(setup):
    client, app, _, _ = setup
    app.state.note_answers_upstream = lambda *_: answer(
        answer="所选文字没有足够依据确认鸟种。", citations=[], insufficient=True
    )
    assert client.post(URL, json=brief()).json()["insufficient"] is True


def test_short_source_accepts_its_complete_quote(setup):
    client, app, _, _ = setup
    app.state.note_answers_upstream = lambda *_: answer(
        answer="原文只记录了疑似，需要补充观察细节。", citations=[{"sourceId": "n1", "quote": "疑似"}]
    )
    response = client.post(URL, json=brief(sources=[{"id": "n1", "title": "", "text": "疑似"}]))
    assert response.status_code == 200
    assert response.json()["citations"][0]["quote"] == "疑似"


def test_auth_body_bound_disabled_provider_and_busy_service_do_not_send_notes(setup):
    client, app, calls, _ = setup
    assert client.post(URL, content=b"x" * 32769).status_code == 413
    client.headers.pop("Authorization")
    assert client.post(URL, json=brief()).status_code == 401
    client.headers["Authorization"] = "Bearer " + app.state.auth.issue("wx:test:notes")
    secret = app.state.settings.qwen_api_key
    app.state.settings.qwen_api_key = secret.__class__("")
    assert client.post(URL, json=brief()).status_code == 503
    app.state.settings.qwen_api_key = secret
    app.state.writing_slots.acquire()
    app.state.writing_slots.acquire()
    try:
        assert client.post(URL, json=brief()).status_code == 429
    finally:
        app.state.writing_slots.release()
        app.state.writing_slots.release()
    assert not calls


def test_note_questions_share_persistent_per_account_writing_quota(setup):
    client, app, _, settings = setup
    assert client.post(URL, json=brief()).status_code == 200
    app.state.writing_upstream = lambda *_: {
        "title": "Title",
        "body": "Body",
        "design": {"style": "nature", "variant": 1},
    }
    journal = {
        "version": 1,
        "requestId": "writing-1",
        "prompt": "edit",
        "purpose": "text",
        "maxChars": 100,
        "images": [],
    }
    assert client.post("/api/v1/journal/suggestions", json=journal).status_code == 200
    assert client.post(URL, json=brief()).status_code == 429
    with TestClient(create_app(settings)) as fresh:
        service = fresh.app
        service.state.note_answers_upstream = app.state.note_answers_upstream
        fresh.headers["Authorization"] = "Bearer " + service.state.auth.issue("wx:test:notes")
        assert fresh.post(URL, json=brief()).status_code == 429
        fresh.headers["Authorization"] = "Bearer " + service.state.auth.issue("wx:test:other")
        assert fresh.post(URL, json=brief()).status_code == 200


def test_provider_payload_is_text_only_has_no_original_ids_and_preserves_evidence_limits(monkeypatch):
    calls = []

    class Transport:
        def open(self, request, timeout):
            assert timeout == 20
            payload = json.loads(request.data)
            calls.append(payload)
            assert payload["model"] == "qwen-plus"
            policy = payload["messages"][0]["content"]
            assert "不是联网搜索" in policy and "逐字相同" in policy
            data = json.loads(payload["messages"][1]["content"])
            assert data == brief()
            assert "offline-provider-test" not in json.dumps(data)
            return BytesIO(
                json.dumps(
                    {"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(answer())}}]}
                ).encode()
            )

    monkeypatch.setattr(note_answers, "build_opener", lambda *_: Transport())
    result = note_answers.generate(
        BusinessSettings(qwen_api_key="offline-provider-test"), note_answers.Brief.model_validate(brief())
    )
    assert result == answer() and len(calls) == 1


def test_provider_failure_is_not_retried_and_does_not_leak_context(setup):
    client, app, calls, _ = setup

    def timeout(*_):
        calls.append("timeout")
        raise ServiceError("TIMEOUT", "provider unavailable", 504)

    app.state.note_answers_upstream = timeout
    reply = client.post(URL, json=brief())
    assert reply.status_code == 504
    assert "清晨" not in reply.text
    assert calls == ["timeout"]


def test_timed_out_waiter_keeps_its_slot_until_the_provider_thread_finishes(setup, monkeypatch):
    import asyncio
    import threading
    import time

    client, app, _, _ = setup
    entered, release = threading.Event(), threading.Event()
    original = asyncio.wait_for

    def slow(*_):
        entered.set()
        release.wait(3)
        return answer()

    async def bounded(awaitable, timeout):
        return await original(awaitable, timeout=0.05)

    app.state.note_answers_upstream = slow
    monkeypatch.setattr(note_answers.asyncio, "wait_for", bounded)
    try:
        response = client.post(URL, json=brief())
        assert response.status_code == 504 and entered.is_set()
        assert app.state.writing_slots.acquire(False)
        assert not app.state.writing_slots.acquire(False)
        app.state.writing_slots.release()
    finally:
        release.set()
    for _ in range(100):
        if app.state.writing_slots.acquire(False):
            if app.state.writing_slots.acquire(False):
                app.state.writing_slots.release()
                app.state.writing_slots.release()
                break
            app.state.writing_slots.release()
        time.sleep(0.01)
    else:
        raise AssertionError("provider completion did not release its original slot")
