import json
from types import SimpleNamespace

import pytest
from pydantic import ValidationError
from test_writing import brief as writing_brief
from test_writing import setup as writing_fixture

from bird_business import journal_assist
from bird_business.journal_assist import Brief, checked_proposal
from bird_common.errors import ServiceError


@pytest.fixture
def setup(tmp_path):
    yield from writing_fixture.__wrapped__(tmp_path)


ROUTE = "/api/v1/journal/edit-suggestions"


def brief(**changes):
    return {
        "version": 1,
        "requestId": "edit-controlled",
        "instructions": "标题居中，关闭音频循环。",
        "includeText": False,
        "allowPageLayout": False,
        "page": {"ratio": "3:4", "style": "nature", "variant": 1, "paper": "plain", "background": "#ffffff"},
        "elements": [
            {"id": "heading", "type": "text", "role": "heading"},
            {"id": "photo", "type": "photo", "role": "photo"},
            {
                "id": "audio",
                "type": "audio",
                "role": "audio",
                "media": {
                    "duration": 20,
                    "start": 0,
                    "end": 20,
                    "loop": True,
                    "muted": False,
                },
            },
        ],
        **changes,
    }


def proposal(changes=None, **fields):
    return {
        "summary": "整理当前页的显示与播放设置。",
        "warnings": [],
        "changes": changes
        if changes is not None
        else [
            {"kind": "textStyle", "id": "heading", "part": "title", "style": {"textAlign": "center"}},
            {"kind": "media", "id": "audio", "loop": False},
        ],
        **fields,
    }


def test_authenticated_suggestions_return_only_validated_scoped_changes(setup):
    client, app, old_calls, _ = setup
    calls = []
    app.state.journal_assist_upstream = lambda _, value: calls.append(value) or proposal()
    result = client.post(ROUTE, json=brief())
    assert result.is_success, result.text
    assert result.headers["cache-control"] == "private, no-store"
    assert result.json() == {"version": 1, "requestId": "edit-controlled", **proposal()}
    assert len(calls) == 1 and old_calls == []
    assert "qwen-test-secret" not in result.text
    client.headers.pop("Authorization")
    assert client.post(ROUTE, json=brief()).status_code == 401


@pytest.mark.parametrize(
    "change",
    [
        {"kind": "delete", "id": "photo"},
        {"kind": "photoStyle", "id": "photo", "style": {"cornerRadius": 12}},
        {"kind": "photoStyle", "id": "photo", "style": {"cornerRadius": 2.5}},
        {"kind": "photoStyle", "id": "photo", "style": {"borderColor": "#fff"}},
        {"kind": "photoStyle", "id": "photo", "style": {"rotation": False}},
        {"kind": "photoStyle", "id": "foreign", "style": {"cornerRadius": 3}},
        {"kind": "photoStyle", "id": "photo", "style": {"src": "https://example.org/new.jpg"}},
        {"kind": "textStyle", "id": "heading", "part": "body", "style": {"fontSize": 128}},
        {"kind": "textStyle", "id": "heading", "part": "title", "style": {"font": "unlicensed-font"}},
        {"kind": "textStyle", "id": "heading", "part": "both", "style": {"x": 10}},
        {"kind": "textStyle", "id": "heading", "part": "title", "style": {}},
        {"kind": "text", "id": "heading", "body": "未选择发送文字"},
        {"kind": "textPosition", "id": "heading", "position": "before-photos"},
        {"kind": "media", "id": "photo", "loop": False},
        {"kind": "media", "id": "audio", "start": 21},
        {"kind": "media", "id": "audio", "end": 0.1},
        {"kind": "media", "id": "audio", "muted": "true"},
        {"kind": "page", "background": "#000000"},
    ],
)
def test_unselected_paths_geometry_text_scope_media_or_page_changes_are_rejected(change):
    with pytest.raises((ValueError, ValidationError)):
        checked_proposal(proposal([change]), Brief.model_validate(brief()))


def test_duplicate_and_overlarge_plans_are_not_partially_returned():
    change = proposal()["changes"][0]
    for changes in [[change, change], [change] * 13]:
        with pytest.raises((ValueError, ValidationError)):
            checked_proposal(proposal(changes), Brief.model_validate(brief()))
    assert checked_proposal(proposal([]), Brief.model_validate(brief()))["changes"] == []


def test_explicit_text_and_whole_page_opt_ins_remain_independent():
    value = brief(includeText=True, allowPageLayout=True)
    value["elements"][0].update(text="疑似一只鸟。", title="观察")
    changes = [
        {"kind": "text", "id": "heading", "body": "一只鸟，种类仍待确认。"},
        {"kind": "page", "variant": 2, "paper": "linen"},
        {"kind": "textPosition", "id": "heading", "position": "before-photos"},
    ]
    assert len(checked_proposal(proposal(changes), Brief.model_validate(value))["changes"]) == 3
    value["elements"][0]["role"] = "caption"
    with pytest.raises(ValueError):
        checked_proposal(proposal(changes), Brief.model_validate(value))


@pytest.mark.parametrize(
    "change",
    [
        {"images": []},
        {"originalPath": "/private/journal"},
        {"instructions": " "},
        {"elements": []},
        {"elements": brief()["elements"] * 2},
        {"elements": [{"id": "heading", "type": "text", "role": "text", "text": "not opted in"}]},
        {
            "elements": [
                {
                    "id": "photo",
                    "type": "photo",
                    "role": "photo",
                    "media": {
                        "duration": 10,
                        "start": 0,
                        "end": 10,
                        "loop": False,
                        "muted": False,
                    },
                }
            ]
        },
    ],
)
def test_invalid_or_unconsented_context_never_reaches_model(setup, change):
    client, app, _, _ = setup
    calls = []
    app.state.journal_assist_upstream = lambda *_: calls.append(1) or proposal()
    response = client.post(ROUTE, json=brief(**change))
    assert response.status_code == 422, response.text
    assert calls == []


def test_body_limit_and_shared_writing_quota_cannot_be_bypassed(setup):
    client, app, _, _ = setup
    app.state.journal_assist_upstream = lambda *_: proposal()
    assert client.post(ROUTE, content=b"x" * 65537).status_code == 413
    assert client.post(ROUTE, json=brief()).is_success
    assert client.post("/api/v1/journal/suggestions", json=writing_brief()).is_success
    assert client.post(ROUTE, json=brief()).status_code == 429


def test_invalid_output_preserves_slot_and_does_not_echo_provider_content(setup):
    client, app, _, _ = setup
    app.state.journal_assist_upstream = lambda *_: {
        "summary": "PRIVATE_PROVIDER_REPLY",
        "changes": [
            {"kind": "photoStyle", "id": "foreign", "style": {"cornerRadius": 3}},
        ],
    }
    result = client.post(ROUTE, json=brief())
    assert result.status_code == 502 and "PRIVATE_PROVIDER_REPLY" not in result.text
    assert app.state.writing_slots.acquire(blocking=False)
    app.state.writing_slots.release()
    app.state.journal_assist_upstream = lambda *_: proposal([])
    assert client.post(ROUTE, json=brief()).is_success


def test_provider_uses_text_model_bounded_json_and_no_media_or_redirects(setup, monkeypatch):
    _, _, _, settings = setup
    observed = {}

    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self, limit):
            assert limit == 65537
            return json.dumps(
                {
                    "choices": [
                        {
                            "finish_reason": "stop",
                            "message": {
                                "content": json.dumps(proposal()),
                            },
                        }
                    ]
                }
            ).encode()

    def opened(request, timeout):
        assert timeout == 20
        observed.update(json.loads(request.data))
        return Reply()

    monkeypatch.setattr(journal_assist, "build_opener", lambda handler: SimpleNamespace(open=opened))
    assert journal_assist.generate(settings, Brief.model_validate(brief())) == proposal()
    assert observed["model"] == settings.qwen_text_model
    assert observed["max_tokens"] == 2400 and observed["response_format"] == {"type": "json_object"}
    policy = observed["messages"][0]["content"]
    assert "没有收到图片、音视频" in policy and "不编造鸟名" in policy
    assert "qwen-test-secret" not in json.dumps(observed)


def test_provider_truncation_and_oversize_fail_closed(setup, monkeypatch):
    _, _, _, settings = setup

    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self, _):
            return b"x" * 65537

    monkeypatch.setattr(
        journal_assist, "build_opener", lambda *_: SimpleNamespace(open=lambda *_a, **_k: Reply())
    )
    with pytest.raises(ServiceError):
        journal_assist.generate(settings, Brief.model_validate(brief()))
