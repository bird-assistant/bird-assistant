import json
from types import SimpleNamespace

import pytest
from test_journal_assist import ROUTE, brief, proposal
from test_writing import setup as writing_fixture

from bird_business import journal_assist
from bird_business.journal_assist import Brief, checked_proposal


@pytest.fixture
def setup(tmp_path):
    yield from writing_fixture.__wrapped__(tmp_path)


def goal_brief():
    value = brief(version=3, includeText=True)
    value["goal"] = {"task": "concise", "maxBodyChars": 120, "keepTypography": True}
    value["elements"][0].update(
        title="观察",
        text="疑似一只鸟，仍待确认。",
        titleStyle={"font": "serif", "fontSize": 40},
        bodyStyle={"font": "sans", "fontSize": 20},
    )
    return value


def goal_proposal(changes=None):
    value = proposal(changes)
    value["explanations"] = [
        {"index": i, "reason": "按目标保留待确认提示。", "sources": ["goal", "element:heading"]}
        for i in range(len(value["changes"]))
    ]
    return value


def test_goal_capability_and_authenticated_version3_contract_are_additive(setup):
    client, app, old_calls, _ = setup
    caps = client.get("/api/v1/journal/capabilities").json()
    assert caps["editorGoalVersion"] == caps["editorContextVersion"] == caps["editorAssistanceVersion"] == 1
    calls = []
    app.state.journal_assist_upstream = lambda _, value: calls.append(value) or goal_proposal()
    result = client.post(ROUTE, json=goal_brief())
    assert result.status_code == 200, result.text
    assert result.json() == {"version": 3, "requestId": "edit-controlled", **goal_proposal()}
    assert result.headers["cache-control"] == "private, no-store"
    assert calls[0].context is None and calls[0].goal.maxBodyChars == 120 and old_calls == []
    client.headers.pop("Authorization")
    assert client.post(ROUTE, json=goal_brief()).status_code == 401


@pytest.mark.parametrize(
    "patch",
    [
        {"goal": None},
        {"goal": {}},
        {"goal": {"task": "other", "maxBodyChars": 120, "keepTypography": True}},
        {"goal": {"task": "concise", "maxBodyChars": 121, "keepTypography": True}},
        {"goal": {"task": "concise", "maxBodyChars": "120", "keepTypography": True}},
        {"goal": {"task": "concise", "maxBodyChars": 120, "keepTypography": 1}},
        {"goal": {"task": "concise", "maxBodyChars": 120, "keepTypography": True, "extra": True}},
        {"includeText": False},
        {"elements": [brief()["elements"][1]]},
        {"elements": [{"id": "heading", "type": "text", "role": "heading", "text": "unconfirmed"}]},
        {"version": 1},
        {"version": 2, "context": {"notes": "only reference", "pages": []}},
    ],
)
def test_invalid_goal_or_unconsented_scope_cannot_reach_the_model(setup, patch):
    client, app, _, _ = setup
    calls = []
    app.state.journal_assist_upstream = lambda *_: calls.append(1) or goal_proposal()
    value = goal_brief()
    value.update(patch)
    assert client.post(ROUTE, json=value).status_code == 422
    assert calls == []


@pytest.mark.parametrize("body", ["文" * 121, "🦉" * 121, "line\n" * 25])
def test_goal_counts_all_codepoints_including_newlines_and_rejects_whole_oversize_plan(body):
    with pytest.raises(ValueError, match="character limit"):
        checked_proposal(
            goal_proposal([{"kind": "text", "id": "heading", "body": body}]),
            Brief.model_validate(goal_brief()),
        )


@pytest.mark.parametrize("body", ["文" * 120, "🦉" * 120, "仍待确认。\nStill unconfirmed."])
def test_unicode_and_mixed_language_text_at_the_selected_bound_remain_valid(body):
    value = checked_proposal(
        goal_proposal([{"kind": "text", "id": "heading", "body": body}]), Brief.model_validate(goal_brief())
    )
    assert value["changes"][0]["body"] == body


@pytest.mark.parametrize(
    "part,style",
    [
        ("both", {"font": "serif"}),
        ("both", {"fontSize": 20}),
        ("title", {"fontSize": 12}),
        ("body", {"font": "mono"}),
    ],
)
def test_preserve_typography_checks_each_changed_title_and_body_part(part, style):
    with pytest.raises(ValueError, match="typography"):
        checked_proposal(
            goal_proposal([{"kind": "textStyle", "id": "heading", "part": part, "style": style}]),
            Brief.model_validate(goal_brief()),
        )


def test_alignment_and_explicit_font_permission_remain_available():
    value = goal_brief()
    change = {
        "kind": "textStyle",
        "id": "heading",
        "part": "body",
        "style": {"textAlign": "center", "bold": True},
    }
    assert checked_proposal(goal_proposal([change]), Brief.model_validate(value))["changes"] == [change]
    value["goal"]["keepTypography"] = False
    change["style"] = {"font": "mono", "fontSize": 16}
    assert checked_proposal(goal_proposal([change]), Brief.model_validate(value))["changes"] == [change]


def test_goal_reference_is_available_only_in_its_version_and_stays_separate_from_page_consent():
    value = goal_brief()
    value["context"] = {"notes": "species unconfirmed", "pages": []}
    assert checked_proposal(goal_proposal([]), Brief.model_validate(value))["explanations"] == []
    with pytest.raises(ValueError, match="page edits"):
        checked_proposal(goal_proposal([{"kind": "page", "variant": 2}]), Brief.model_validate(value))
    value.pop("goal")
    value["version"] = 2
    with pytest.raises(ValueError, match="reference source"):
        checked_proposal(goal_proposal(), Brief.model_validate(value))


def test_invalid_goal_output_does_not_echo_private_text_or_leak_a_concurrency_slot(setup):
    client, app, _, _ = setup
    app.state.journal_assist_upstream = lambda *_: {
        **goal_proposal([{"kind": "text", "id": "heading", "body": "private-input-" * 20}]),
        "summary": "PRIVATE_OUTPUT",
    }
    response = client.post(ROUTE, json=goal_brief())
    assert response.status_code == 502
    assert "PRIVATE_OUTPUT" not in response.text and "private-input" not in response.text
    assert app.state.writing_slots.acquire(blocking=False)
    app.state.writing_slots.release()
    app.state.journal_assist_upstream = lambda *_: goal_proposal([])
    assert client.post(ROUTE, json=goal_brief()).is_success


def test_goal_provider_policy_uses_bound_controls_without_conflicting_with_the_output_schema(
    setup, monkeypatch
):
    _, _, _, settings = setup
    observed = {}

    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self, _):
            return json.dumps({"choices": [{"message": {"content": json.dumps(goal_proposal())}}]}).encode()

    def opened(request, timeout):
        observed.update(json.loads(request.data))
        assert timeout == 20
        return Reply()

    monkeypatch.setattr(journal_assist, "build_opener", lambda _: SimpleNamespace(open=opened))
    assert journal_assist.generate(settings, Brief.model_validate(goal_brief())) == goal_proposal()
    policy = observed["messages"][0]["content"]
    assert "goal.maxBodyChars" in policy and "不通过缩小字体" in policy and "sources中引用goal" in policy
    assert "只返回summary、warnings、changes、explanations，" in policy
    sent = json.loads(observed["messages"][1]["content"])
    assert sent["goal"] == goal_brief()["goal"] and "context" not in sent
    assert observed["max_tokens"] == 4000 and "qwen-test-secret" not in json.dumps(observed)
