import json
from datetime import datetime, timedelta
from io import BytesIO
from urllib.error import HTTPError

import pytest
from fastapi.testclient import TestClient

from bird_business import trip, trip_diagnostics, trip_harness
from bird_business.app import create_app
from bird_business.config import BusinessSettings
from bird_business.trip_advice import BEIJING
from bird_common.errors import ServiceError
from bird_common.logging import JsonFormatter

ROUTE = "/api/v1/map/trip-plan"


def finished_stages(caplog):
    return [
        row
        for row in caplog.records
        if row.name == "bird_business.trip_diagnostics" and row.getMessage() == "trip_stage_finished"
    ]


def test_model_round_timings_correlate_without_logging_private_content(advisor, monkeypatch, caplog):
    client, (owner, _), body = advisor
    caplog.set_level("INFO", logger="bird_business.trip_diagnostics")
    clock = [100.0]
    for module in (trip, trip_harness, trip_diagnostics):
        monkeypatch.setattr(module, "monotonic", lambda: clock[0])
    calls = []

    def chat(_settings, payload, _timeout):
        calls.append(payload)
        clock[0] += len(calls)
        if len(calls) == 1:
            return {
                "tool_calls": [
                    {
                        "id": "private-tool-id",
                        "function": {
                            "name": "get_species_guide",
                            "arguments": json.dumps({"name": "PRIVATE_TOOL_ARGUMENT"}),
                        },
                    }
                ]
            }
        if len(calls) == 2:
            return {"content": '{"ready":true}'}
        return final()

    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    response = client.post(
        ROUTE,
        headers={**owner, "X-Request-ID": "trip-rounds-001"},
        json={**body, "question": "PRIVATE_QUESTION_CONTENT"},
    )
    assert response.is_success and response.json()["trace"]["calls"] == 3
    rows = finished_stages(caplog)
    model = [row for row in rows if row.detail["stage"] in {"lookup", "final", "repair"}]
    assert [row.detail["stage"] for row in model] == ["lookup", "lookup", "final"]
    assert [row.duration_ms for row in model] == [1000, 2000, 3000]
    assert [row.detail["call"] for row in model] == [1, 2, 3]
    assert all(row.detail["budget_ms"] > 0 for row in model)
    assert {row.detail["stage"] for row in rows} >= {"collect", "initial_evidence", "tool"}
    assert all(row.request_id == response.headers["x-request-id"] == "trip-rounds-001" for row in rows)
    serialized = "\n".join(JsonFormatter().format(row) for row in caplog.records if row.name == rows[0].name)
    for private in (
        "PRIVATE_QUESTION_CONTENT",
        "PRIVATE_TOOL_ARGUMENT",
        "private-tool-id",
        "test-offline",
        str(body["latitude"]),
        str(body["longitude"]),
    ):
        assert private not in serialized


def test_lookup_timeout_is_logged_before_grounded_finalization(advisor, monkeypatch, caplog):
    client, (owner, _), body = advisor
    caplog.set_level("INFO", logger="bird_business.trip_diagnostics")
    clock = [100.0]
    for module in (trip, trip_harness, trip_diagnostics):
        monkeypatch.setattr(module, "monotonic", lambda: clock[0])
    count = 0

    def chat(_settings, _payload, timeout):
        nonlocal count
        count += 1
        if count == 1:
            clock[0] += timeout
            raise ServiceError("TRIP_TIMEOUT", "PRIVATE_PROVIDER_MESSAGE", 504)
        clock[0] += 1
        return final()

    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    response = client.post(ROUTE, headers={**owner, "X-Request-ID": "trip-lookup-001"}, json=body)
    assert response.is_success and response.json()["trace"]["lookupTimedOut"] is True
    rows = [row for row in finished_stages(caplog) if row.detail["stage"] in {"lookup", "final"}]
    assert [row.detail["outcome"] for row in rows] == ["error", "ok"]
    assert rows[0].detail["error_code"] == "TRIP_TIMEOUT"
    assert rows[0].duration_ms == rows[0].detail["budget_ms"] == 20000
    assert all(row.request_id == "trip-lookup-001" for row in rows)
    assert "PRIVATE_PROVIDER_MESSAGE" not in caplog.text


def test_final_can_use_34_seconds_after_a_fast_lookup(advisor, monkeypatch):
    client, (owner, _), body = advisor
    clock = [100.0]
    for module in (trip, trip_harness):
        monkeypatch.setattr(module, "monotonic", lambda: clock[0])

    def chat(_settings, payload, timeout):
        if "tools" in payload:
            clock[0] += 6
            return {"content": '{"ready":true}'}
        assert timeout == 42
        clock[0] += 34
        return final()

    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    response = client.post(ROUTE, headers=owner, json=body)
    assert response.is_success and response.json()["engine"] == "dashscope"


@pytest.mark.parametrize("records", [True, False])
def test_final_timeout_returns_verified_search_and_logs_round(advisor, monkeypatch, caplog, records):
    client, (owner, _), body = advisor
    if records:
        add_map_record(client, GROSBEAK)
        body = {**body, "speciesIds": [GROSBEAK]}
    add_map_record(client, WALLCREEPER, "pending")
    caplog.set_level("INFO", logger="bird_business.trip_diagnostics")
    count = 0

    def chat(_settings, _payload, _timeout):
        nonlocal count
        count += 1
        if count == 1:
            return {"content": '{"ready":true}', "usage": {"total_tokens": 13}}
        raise ServiceError("TRIP_TIMEOUT", "cloud response timeout", 504)

    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    response = client.post(ROUTE, headers={**owner, "X-Request-ID": "trip-final-001"}, json=body)
    assert response.status_code == 200
    plan = response.json()
    assert plan["engine"] == "public-records" and "规划超时" in plan["brief"]["headline"]
    assert plan["trace"]["fallbackReason"] == "TRIP_TIMEOUT"
    for stage in ("collectionMs", "planningMs"):
        assert isinstance(plan["trace"][stage], int) and plan["trace"][stage] >= 0
    assert plan["trace"]["calls"] == 2 and plan["trace"]["tokens"] == 13
    assert plan["sources"][0]["id"] == "F0" and "红翅旋壁雀" not in response.text
    if records:
        assert plan["stops"][0]["birds"][0]["id"] == GROSBEAK and "黑尾蜡嘴雀" in plan["answer"]
    else:
        assert not plan["stops"] and not plan["parks"] and "没有检索到公开鸟讯" in plan["answer"]
    assert client.post(ROUTE, headers=owner, json=body).json() == plan and count == 2
    row = next(row for row in finished_stages(caplog) if row.detail["stage"] == "final")
    assert row.detail["outcome"] == "error" and row.detail["error_code"] == "TRIP_TIMEOUT"
    assert row.detail["call"] == 2 and row.request_id == response.headers["x-request-id"]


def test_format_repair_has_a_distinct_timing_stage(advisor, monkeypatch, caplog):
    client, (owner, _), body = advisor
    caplog.set_level("INFO", logger="bird_business.trip_diagnostics")
    replies = iter([{"content": '{"ready":true}'}, {"content": "invalid output"}, final()])
    monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_: next(replies))
    assert client.post(ROUTE, headers=owner, json=body).is_success
    rows = [row for row in finished_stages(caplog) if row.detail["stage"] in {"lookup", "final", "repair"}]
    assert [row.detail["stage"] for row in rows] == ["lookup", "final", "repair"]


def test_unexpected_stage_error_does_not_log_exception_text_or_untrusted_tool_name(caplog):
    caplog.set_level("INFO", logger="bird_business.trip_diagnostics")
    with (
        pytest.raises(RuntimeError, match="PRIVATE_EXCEPTION"),
        trip_diagnostics.trip_stage("trip-error-001", "tool", tool="PRIVATE_TOOL_NAME"),
    ):
        raise RuntimeError("PRIVATE_EXCEPTION")
    row = finished_stages(caplog)[0]
    assert row.detail["tool"] == "unknown" and row.detail["error_code"] == "INTERNAL_ERROR"
    assert "PRIVATE_" not in caplog.text


def test_evidence_exhausting_the_budget_is_distinct_from_a_model_timeout(monkeypatch, caplog):
    caplog.set_level("INFO", logger="bird_business.trip_diagnostics")
    clock = [100.0]
    for module in (trip_harness, trip_diagnostics):
        monkeypatch.setattr(module, "monotonic", lambda: clock[0])

    class Evidence:
        def initial(self):
            clock[0] += 49
            return {}

    def forbidden(*_args):
        pytest.fail("a depleted consultation must not start a provider call")

    with pytest.raises(ServiceError) as error:
        trip_harness.run_harness(
            None, {}, [], Evidence(), 148, forbidden, trace={}, request_id="trip-deadline-001"
        )
    assert error.value.code == "TRIP_TIMEOUT"
    rows = finished_stages(caplog)
    assert [row.detail["stage"] for row in rows] == ["initial_evidence", "deadline"]
    assert rows[0].duration_ms == 49000
    assert rows[1].detail["error_code"] == "TRIP_TIMEOUT"


def test_radius_uses_private_origin_while_model_and_public_points_stay_coarse(advisor, monkeypatch):
    client, (owner, _), body = advisor
    add_map_record(client, GROSBEAK)
    with client.app.state.community.transaction() as db:
        db.execute("UPDATE publications SET lat=40.2,lon=116.5 WHERE id=?", (GROSBEAK,))
    origin = {"latitude": 39.95001, "longitude": 116.35001}
    seen = []
    nearby = trip.nearby

    def capture(db, point, *args):
        seen.append(point.copy())
        return nearby(db, point, *args)

    def chat(_settings, payload, _timeout):
        initial = json.loads(payload["messages"][-1]["content"])
        assert initial["request"]["areaGCJ02"] == {"latitude": 40.0, "longitude": 116.4}
        assert initial["evidence"]["F0"]["areas"] == []
        assert all(str(value) not in json.dumps(payload) for value in origin.values())
        return final()

    monkeypatch.setattr(trip, "nearby", capture)
    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    response = client.post(ROUTE, headers=owner, json={**body, **origin, "radius": 30})
    assert response.is_success and seen == [origin]
    with client.app.state.community.transaction() as db:
        assert tuple(db.execute("SELECT lat,lon FROM publications WHERE id=?", (GROSBEAK,)).fetchone()) == (
            40.2,
            116.5,
        )


def test_optional_qwen_lookup_timeout_still_finalizes_verified_evidence(advisor, monkeypatch):
    client, (owner, _), body = advisor
    clock = [trip_harness.monotonic()]
    monkeypatch.setattr(trip_harness, "monotonic", lambda: clock[0])
    calls = []

    def chat(settings, payload, timeout):
        calls.append(payload)
        if len(calls) == 1:
            clock[0] += timeout
            raise ServiceError("TRIP_TIMEOUT", "offline timeout", 504)
        assert "tools" not in payload
        assert payload["response_format"] == {"type": "json_object"}
        return final()

    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    reply = client.post(ROUTE, headers=owner, json={**body, "radius": 50})
    assert reply.status_code == 200
    assert reply.json()["trace"]["lookupTimedOut"] is True
    assert len(calls) == 2


@pytest.fixture
def advisor(tmp_path, monkeypatch):
    settings = BusinessSettings(
        database_path=tmp_path / "harness.sqlite",
        mobile_signing_key="1" * 64,
        trip_api_key="test-offline",
        allow_anonymous=False,
    )
    unavailable = {"available": False, "hours": [], "source": "MET Norway"}
    monkeypatch.setattr("bird_business.trip_evidence.weather_at", lambda *_: unavailable)
    with TestClient(create_app(settings)) as client:
        tokens = [
            {"Authorization": "Bearer " + client.app.state.auth.issue(subject)}
            for subject in ("user-a", "user-b")
        ]
        body = {
            "latitude": 39.9137,
            "longitude": 116.4128,
            "hours": 2,
            "radius": 30,
            "startHour": 7,
            "date": (datetime.now(BEIJING).date() + timedelta(days=1)).isoformat(),
            "question": "带孩子去公园，如何安排？",
            "requestId": "question-001",
        }
        yield client, tokens, body


def final(**changes):
    plan = {
        "answer": "可以从附近公园开始。目前没有对应时段的预报，出门前再查一次。",
        "destinations": ["P1"],
        "sources": ["P1", "W0"],
        "stages": [{"offsetMinutes": 10, "action": "在步道上安静观察"}],
    }
    return {"content": json.dumps({**plan, **changes}), "usage": {"total_tokens": 42}}


GROSBEAK = "avibase-507C9379"
SWAN = "avibase-46B54DB1"
WALLCREEPER = "avibase-89C42590"


def add_map_record(client, species, status="approved"):
    with client.app.state.community.transaction() as db:
        db.execute(
            """INSERT INTO publications(id,owner,channel,status,display,species,lat,lon,day,created)
               VALUES(?, 'observer', 'map', ?, '{}', ?, 39.9, 116.4, ?, '')""",
            (species, status, species, datetime.now(BEIJING).date().isoformat()),
        )


def test_selected_grosbeak_without_public_records_does_not_substitute_other_birds(advisor, monkeypatch):
    client, (owner, _), body = advisor
    add_map_record(client, WALLCREEPER)
    add_map_record(client, GROSBEAK, "pending")
    monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_: pytest.fail("unexpected provider request"))
    query = {**body, "species": GROSBEAK, "question": "这个时段去哪儿观鸟？"}
    reply = client.post(ROUTE, headers=owner, json=query)
    assert reply.is_success
    result = reply.json()
    assert result["focus"] == "黑尾蜡嘴雀" and "黑尾蜡嘴雀" in result["brief"]["headline"]
    assert "30公里" in result["answer"] and "过去一年" in result["answer"]
    assert "红翅旋壁雀" not in reply.text
    assert not result["stops"] and not result["parks"] and not result["referenceMap"]
    assert result["trace"]["calls"] == 0 and result["sources"][0]["id"] == "F0"
    assert result["trace"]["recordsReason"] == "NO_TARGET_SITES"
    assert client.post(ROUTE, headers=owner, json=query).json() == result


@pytest.mark.parametrize("off_topic", ["headline", "also_recommends_other_bird", ""])
def test_multiple_targets_only_use_selected_records_and_guard_visible_headline(
    advisor, monkeypatch, off_topic
):
    client, (owner, _), body = advisor
    add_map_record(client, GROSBEAK)
    add_map_record(client, WALLCREEPER)

    def chat(settings, payload, timeout):
        initial = json.loads(payload["messages"][-1]["content"])
        assert initial["evidence"]["F0"]["areas"][0]["birds"] == ["黑尾蜡嘴雀"]
        assert [row["hasRecords"] for row in initial["request"]["targetCoverage"]] == [True, False]
        headline = "去看红翅旋壁雀" if off_topic == "headline" else "黑尾蜡嘴雀有公开记录，可从这片区域开始"
        watch = ["沿岩坡看红翅旋壁雀"] if off_topic == "also_recommends_other_bird" else []
        return final(
            answer="有黑尾蜡嘴雀的记录，黑天鹅暂无公开记录。",
            destinations=["A1"],
            sources=["A1"],
            brief={
                "headline": headline,
                "reasons": [],
                "watchFor": watch,
                "preparation": [],
                "uncertainty": [],
            },
        )

    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    query = {**body, "speciesIds": [GROSBEAK, SWAN], "question": "怎么走？"}
    response = client.post(ROUTE, headers=owner, json=query)
    assert response.is_success
    result = response.json()
    assert result["focus"] == "黑尾蜡嘴雀、黑天鹅"
    assert result["engine"] == ("public-records" if off_topic else "dashscope")
    assert result["trace"].get("recordsReason") == ("TARGET_MISMATCH" if off_topic else None)
    assert "黑尾蜡嘴雀" in result["brief"]["headline"] and "红翅旋壁雀" not in response.text
    assert result["stops"][0]["birds"][0]["id"] == GROSBEAK
    assert [row["hasRecords"] for row in result["targetCoverage"]] == [True, False]


def test_structured_brief_is_validated_and_keeps_evidence_cards(advisor, monkeypatch):
    client, (owner, _), body = advisor
    brief = {
        "headline": "先从附近公园开始，沿步道慢慢观察。",
        "reasons": ["适合作为初次踏查地点"],
        "watchFor": [],
        "preparation": ["带上望远镜"],
        "uncertainty": ["暂无对应时段的天气预报"],
    }
    monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_: final(brief=brief))
    result = client.post(ROUTE, headers=owner, json=body)
    assert result.is_success and result.json()["brief"] == brief
    assert result.json()["parks"] and result.json()["sources"]
    monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_: final(brief={**brief, "headline": "长" * 91}))
    failure = client.post(ROUTE, headers=owner, json={**body, "requestId": "invalid-brief"})
    assert failure.status_code == 502 and failure.json()["error"]["code"] == "TRIP_OUTPUT"


def test_chat_tools_followup_idempotency_and_owner(advisor, monkeypatch):
    client, (owner, other), body = advisor
    requests = []

    def chat(settings, payload, timeout):
        requests.append(json.loads(json.dumps(payload)))
        if len(requests) == 1:
            assert "39.9137" not in str(payload) and "test-offline" not in str(payload)
            return {
                "tool_calls": [
                    {
                        "id": "call-1",
                        "function": {
                            "name": "get_species_guide",
                            "arguments": json.dumps({"name": "树麻雀"}),
                        },
                    }
                ]
            }
        if len(requests) == 2:
            assert json.loads(payload["messages"][-1]["content"])["matches"][0]["name"]
            return final(sources=["G1", "P1", "W0"])
        assert any(msg["role"] == "assistant" and "附近公园" in msg["content"] for msg in payload["messages"])
        return final()

    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    result = client.post(ROUTE, headers=owner, json=body).json()
    assert result["engine"] == "dashscope" and result["trace"]["tools"] == 1 and result["trace"]["calls"] == 2
    assert result["guideCards"][0]["id"] and result["weatherCards"][0]["available"] is False
    assert client.post(ROUTE, headers=owner, json=body).json() == result and len(requests) == 2
    assert client.post(ROUTE, headers=owner, json={**body, "hours": 3}).status_code == 409
    followup = {**body, "requestId": "question-002", "question": "如果下雨呢？", "parentTurn": result["turn"]}
    assert client.post(ROUTE, headers=other, json=followup).status_code == 410
    assert client.post(ROUTE, headers=owner, json=followup).is_success and len(requests) == 3


def test_validation_repair_and_no_fabricated_fallback(advisor, monkeypatch):
    client, (owner, _), body = advisor
    messages = [
        final(destinations=["P99"]),
        final(),
    ]
    monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_: messages.pop(0))
    assert client.post(ROUTE, headers=owner, json=body).json()["trace"]["calls"] == 2
    monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_: final(sources=["G99"]))
    failure = client.post(ROUTE, headers=owner, json={**body, "requestId": "question-002"})
    assert failure.status_code == 502 and failure.json()["error"]["code"] == "TRIP_OUTPUT"
    monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_: final())
    assert client.post(ROUTE, headers=owner, json={**body, "requestId": "question-002"}).is_success


def test_prose_then_valid_park_with_separate_evidence(advisor, monkeypatch):
    client, (owner, _), body = advisor
    add_map_record(client, "avibase-76C44D5A")
    requests = []

    def chat(settings, payload, timeout):
        requests.append(payload)
        if len(requests) == 1:
            return {"content": "红嘴蓝鹊的出行建议如下。"}
        assert payload["response_format"] == {"type": "json_object"}
        if len(requests) == 2:
            return final(sources=["P99"])
        return final(
            answer="附近有红嘴蓝鹊的历史记录，可沿公园步道踏查。园内是否出现仍需观察。",
            sources=["F0", "W0"],
            stages=[{"offsetMinutes": 120, "action": "结束观察"}],
        )

    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    response = client.post(ROUTE, headers=owner, json={**body, "question": "我想看红嘴蓝鹊，应该去哪里"})
    assert response.is_success and len(requests) == 3
    plan = response.json()
    assert [source["id"] for source in plan["sources"][:3]] == ["F0", "W0", "P1"]
    assert plan["sources"][3]["url"].startswith("https://yllhj.beijing.gov.cn/")
    assert plan["parks"] and plan["stages"][0]["time"] == "09:00"


def test_auth_cost_limits_and_unconfigured(advisor, monkeypatch):
    client, (owner, _), body = advisor
    assert client.post(ROUTE, json=body).status_code == 401
    monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_: final())
    settings = client.app.state.settings
    monkeypatch.setattr(settings, "trip_global_hourly", 1)
    assert client.post(ROUTE, headers=owner, json=body).is_success
    assert client.post(ROUTE, headers=owner, json={**body, "requestId": "question-002"}).status_code == 429
    monkeypatch.setattr(settings, "trip_api_key", type(settings.trip_api_key)(""))
    assert (
        client.post(ROUTE, headers=owner, json={**body, "requestId": "question-003"}).json()["error"]["code"]
        == "TRIP_NOT_CONFIGURED"
    )
    assert client.post(ROUTE, headers=owner, json={**body, "date": "2020-01-01"}).status_code == 422


def test_wire_protocol_two_tool_rounds_then_json(advisor, monkeypatch):
    client, (owner, _), body = advisor
    sent = []

    class Transport:
        def open(self, request, timeout):
            payload = json.loads(request.data)
            sent.append(payload)
            assert request.full_url == trip_harness.ENDPOINT and payload["model"] == "qwen-plus"
            assert request.get_header("Authorization") == "Bearer test-offline"
            assert 0 < timeout <= (20 if "tools" in payload else 48)
            if len(sent) < 3:
                if len(sent) == 2:
                    assert json.loads(payload["messages"][-1]["content"])["area"]
                name, args = (
                    ("get_forecast", {"area": "P1"})
                    if len(sent) == 1
                    else ("get_species_guide", {"name": "树麻雀"})
                )
                message = {
                    "tool_calls": [
                        {
                            "id": "call" + str(len(sent)),
                            "function": {"name": name, "arguments": json.dumps(args)},
                        }
                    ]
                }
                reason = "tool_calls"
            else:
                assert payload["response_format"] == {"type": "json_object"} and "tools" not in payload
                assert payload["messages"][-1]["tool_call_id"] == "call2"
                message = final(sources=["W1", "P1", "G1"])
                reason = "stop"
            return BytesIO(
                json.dumps(
                    {
                        "usage": {"total_tokens": 10},
                        "choices": [{"message": message, "finish_reason": reason}],
                    }
                ).encode()
            )

    monkeypatch.setattr(trip_harness, "build_opener", lambda *_: Transport())
    plan = client.post(ROUTE, headers=owner, json=body).json()
    assert len(plan["weatherCards"]) == 2 and plan["guideCards"] and plan["trace"]["tokens"] == 30
    assert plan["trace"]["calls"] == 3 and plan["trace"]["tools"] == 2


def test_protected_species_and_empty_weather(advisor, monkeypatch):
    client, (owner, _), body = advisor
    with client.app.state.community.transaction() as db:
        species = db.execute("SELECT id FROM taxa WHERE sensitive=1 LIMIT 1").fetchone()[0]

    def chat(settings, payload, timeout):
        initial = json.loads(payload["messages"][-1]["content"])
        assert initial["request"]["protectedSpecies"]
        assert initial["evidence"]["F0"] == {"areas": [], "parks": []}
        assert not initial["evidence"]["W0"]["available"]
        return final(destinations=[], sources=["F0", "W0"], stages=[])

    monkeypatch.setattr(trip_harness, "cloud_chat", chat)
    response = client.post(ROUTE, headers=owner, json={**body, "species": species})
    assert response.is_success and not response.json()["stops"] and not response.json()["parks"]


@pytest.mark.parametrize(
    ("status", "code"),
    [(401, "TRIP_PROVIDER_AUTH"), (429, "TRIP_PROVIDER_BUSY"), (500, "TRIP_PROVIDER"), (504, "TRIP_TIMEOUT")],
)
def test_provider_errors_are_sanitized(status, code, monkeypatch):
    class Upstream:
        def open(self, request, timeout):
            assert request.full_url == trip_harness.ENDPOINT
            raise HTTPError(request.full_url, status, "secret-provider-message", {}, BytesIO())

    monkeypatch.setattr(trip_harness, "build_opener", lambda *_: Upstream())
    with pytest.raises(ServiceError) as error:
        trip_harness.cloud_chat(BusinessSettings(trip_api_key="test-only"), {"messages": []}, 3)
    assert error.value.code == code and "secret-provider" not in str(error.value)


def test_place_advice_uses_named_map_references_and_never_turns_grid_records_into_park_sightings(advisor):
    from bird_business.trip_evidence import TripEvidence
    from bird_business.trip_harness import Answer
    from bird_business.trip_parks import park_points

    client, _, body = advisor
    summer = next(park for park in park_points() if "颐和园" in park["name"])
    site = {
        "name": "北京",
        "point": {"latitude": 40.0, "longitude": 116.3},
        "km": 1.2,
        "latest": "2026-11-01",
        "count": 3,
        "richness": 1,
        "seasonal": 2,
        "birds": [],
    }
    evidence = TripEvidence(
        client.app.state.community, body, datetime.now(BEIJING), 2, [site], [{**summer, "km": 2.1}]
    )
    evidence.forecast = lambda _: {}
    initial = evidence.initial()
    assert initial["F0"]["parks"][0]["context"]["landscape"]
    assert initial["F0"]["parks"][0]["nearbyAreas"] == ["A1"]
    answer = Answer(
        answer="先到P1，再留意A1区域的历史资料。",
        destinations=["P1"],
        sources=["P1", "A1"],
        stages=[{"offsetMinutes": 20, "action": "从P1公共岸线安静观察。"}],
        visits=[
            {
                "destination": "P1",
                "why": "有公开的水域与林地资料",
                "habitats": ["若水面未结冰，可从公共步道扫描水面。"],
                "watchFor": [],
                "timing": "结合当日天气调整停留时间。",
                "uncertainty": "邻近网格的记录并不证明鸟在园内。",
            }
        ],
    )
    evidence.validate(answer)
    result = evidence.render(answer)
    assert "P1" not in result["answer"] and "A1" not in result["answer"]
    assert "颐和园" in result["answer"] and "40.0°" in result["answer"]
    assert result["visits"][0]["name"] == summer["name"]
    assert result["referenceMap"][0]["kind"] == "park"
    assert "非精确" in result["referenceMap"][1]["precisionLabel"]
    assert "P1" not in result["stages"][0]["action"]
    invalid = answer.model_copy(update={"answer": "建议去A99区域"})
    with pytest.raises(ValueError, match="unknown location"):
        evidence.validate(invalid)
    invalid = answer.model_copy(
        update={"visits": [answer.visits[0].model_copy(update={"destination": "A1"})]}
    )
    with pytest.raises(ValueError, match="unlinked"):
        evidence.validate(invalid)


def test_structured_place_advice_rejects_unknown_and_duplicate_destinations(advisor, monkeypatch):
    client, (owner, _), body = advisor
    visit = {
        "destination": "P1",
        "why": "附近可踏查地点",
        "habitats": ["可在允许通行的步道观察；实际生境待现场确认。"],
        "watchFor": [],
        "timing": "天气未知，出发前再查。",
        "uncertainty": "无该园直接鸟讯。",
    }
    for index, visits in enumerate([[{**visit, "destination": "P99"}], [visit, visit]]):
        monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_, visits=visits: final(visits=visits))
        result = client.post(ROUTE, headers=owner, json={**body, "requestId": f"bad-visits-{index}"})
        assert result.status_code == 502 and result.json()["error"]["code"] == "TRIP_OUTPUT"


def test_minute_departure_replay_and_stage_offsets(advisor, monkeypatch):
    client, (owner, _), body = advisor
    monkeypatch.setattr(trip_harness, "cloud_chat", lambda *_: final())
    exact = {**body, "startMinute": 47}
    answer = client.post(ROUTE, headers=owner, json=exact)
    assert answer.is_success, answer.text
    data = answer.json()
    assert data["start"][11:16] == "07:47" and data["end"][11:16] == "09:47"
    assert data["stages"][0]["time"] == "07:57"
    assert client.post(ROUTE, headers=owner, json=exact).json() == data
    assert client.post(ROUTE, headers=owner, json=body).status_code == 409
    for wrong in (-1, 60, "30", True):
        assert client.post(ROUTE, headers=owner, json={**body, "startMinute": wrong}).status_code == 422
    legacy = {**body, "requestId": "legacy-zero"}
    receipt = client.post(ROUTE, headers=owner, json=legacy)
    assert receipt.is_success
    zero = client.post(ROUTE, headers=owner, json={**legacy, "startMinute": 0})
    assert zero.json() == receipt.json()
