"""Exercise the real serialized body at the provider boundary, without a key or user data."""

import json
from io import BytesIO
from types import SimpleNamespace
from urllib.error import HTTPError

import pytest
from test_journal_assist import brief as page
from test_journal_context import context_brief
from test_journal_goals import goal_brief
from test_note_answers import brief as note
from test_writing import brief as draft

from bird_business import bird_finder, journal_assist, note_answers, transcription, writing
from bird_business.config import BusinessSettings
from bird_common.errors import ServiceError


def invoke(module, payload):
    settings = BusinessSettings(qwen_api_key="controlled")
    if module is transcription:
        return module.transcribe(settings, b"sample")
    brief = module.Brief.model_validate(payload())
    return module.generate(settings, brief, []) if module is writing else module.generate(settings, brief)


@pytest.mark.parametrize(
    "module,payload",
    [
        (writing, draft),
        (note_answers, note),
        (journal_assist, page),
        (journal_assist, context_brief),
        (journal_assist, goal_brief),
    ],
)
def test_json_mode_has_explicit_server_instruction_even_with_plain_user_text(monkeypatch, module, payload):
    def open_request(request, timeout):
        body = json.loads(request.data)
        assert body["response_format"] == {"type": "json_object"}
        assert body["enable_thinking"] is False
        system = body["messages"][0]
        assert system["role"] == "system" and "json" in system["content"].lower()
        return BytesIO(b'{"choices":[{"finish_reason":"stop","message":{"content":"{}"}}]}')

    monkeypatch.setattr(module, "build_opener", lambda _: SimpleNamespace(open=open_request))
    assert invoke(module, payload) == {}


@pytest.mark.parametrize(
    "status,expected,code",
    [
        (400, 502, "PROVIDER_INPUT"),
        (401, 503, "PROVIDER_AUTH"),
        (403, 503, "PROVIDER_AUTH"),
        (404, 503, "MODEL_UNAVAILABLE"),
        (429, 429, "RATE_LIMITED"),
        (503, 503, "UPSTREAM_UNAVAILABLE"),
        (408, 504, "TIMEOUT"),
        (504, 504, "TIMEOUT"),
    ],
)
def test_page_provider_status_is_distinct_from_login_and_route_absence(monkeypatch, status, expected, code):
    def open_request(req, timeout):
        raise HTTPError(req.full_url, status, "private upstream details", {}, None)

    monkeypatch.setattr(journal_assist, "build_opener", lambda _: SimpleNamespace(open=open_request))
    with pytest.raises(ServiceError) as error:
        invoke(journal_assist, page)
    assert (error.value.status_code, error.value.code) == (expected, code)
    assert "private" not in str(error.value)


@pytest.mark.parametrize(
    "module,payload", [(writing, draft), (journal_assist, page), (note_answers, note), (transcription, None)]
)
@pytest.mark.parametrize("choice", [None, "internal-provider-text", {"message": {"content": []}}])
def test_malformed_completion_is_an_invalid_reply_not_a_server_crash(monkeypatch, module, payload, choice):
    def open_request(req, timeout):
        return BytesIO(json.dumps({"choices": [choice]}).encode())

    monkeypatch.setattr(module, "build_opener", lambda _: SimpleNamespace(open=open_request))
    with pytest.raises(ServiceError) as error:
        invoke(module, payload)
    assert (error.value.status_code, error.value.code) == (502, "INVALID_OUTPUT")
    assert "internal-provider-text" not in str(error.value)


def test_finder_rejects_null_choice_even_with_valid_citations():
    source = {"index": 1, "url": "https://example.org/report", "title": "Observation"}
    output = {"choices": [None], "search_info": {"search_results": [source]}}
    with pytest.raises(ServiceError) as error:
        bird_finder.resolve_answer({"output": output}, [], {}, 30)
    assert (error.value.status_code, error.value.code) == (502, "FINDER_OUTPUT")
