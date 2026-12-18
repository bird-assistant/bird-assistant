"""Bounded claim attribution and genuine provider freshness, not model-quality evaluation."""

import json
from datetime import datetime
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from test_bird_finder import envelope

from bird_business import bird_finder
from bird_business.app import create_app
from bird_business.config import BusinessSettings
from bird_business.trip_advice import BEIJING
from bird_common.errors import ServiceError

ORIGIN = {"latitude": 40, "longitude": 116.3}
CANDIDATES = [{"id": "P0", "name": "北京颐和园", "point": ORIGIN}]
RETRIEVED = "2026-12-08T10:00:00+08:00"


def claim_envelope(edit=None):
    value = envelope()
    answer = json.loads(value["output"]["choices"][0]["message"]["content"])
    item = answer["items"][0]
    item["speciesIds"] = ["duck"]
    item["evidence"] = [
        {
            "kind": "habitat",
            "text": "一般水域生境资料，不证明该地当天有鸟。",
            "speciesIds": ["duck"],
            "sourceIndices": [1],
        }
    ]
    if edit:
        edit(item)
    value["output"]["choices"][0]["message"]["content"] = json.dumps(answer)
    return value


def resolve(value):
    return bird_finder.resolve_answer(value, CANDIDATES, ORIGIN, 30, {"duck"}, RETRIEVED)


def test_single_provider_claim_keeps_the_same_validation_as_an_array():
    def single_claim(index):
        def unwrap(item):
            item["evidence"] = {**item["evidence"][0], "sourceIndices": [index]}

        return claim_envelope(unwrap)

    assert resolve(single_claim(1)) == resolve(claim_envelope())
    for invalid in (0, 2, True, "1"):
        with pytest.raises(ServiceError) as failure:
            resolve(single_claim(invalid))
        assert failure.value.code == "FINDER_OUTPUT"


def test_search_leads_with_the_requested_area_season_and_birds():
    context = {
        "targets": [{"name": "鸳鸯"}, {"name": "绿头鸭"}],
        "candidatePlaces": CANDIDATES,
        "origin": ORIGIN,
        "seasonMonth": 12,
    }
    query, details = bird_finder.search_prompt(context).split("\n", 1)
    assert all(text in query for text in ("北京颐和园", "12月", "鸳鸯", "绿头鸭"))
    assert json.loads(details) == context
    query = bird_finder.search_prompt({**context, "candidatePlaces": []}).split("\n")[0]
    assert "40" in query and "116.3" in query


def test_bad_place_does_not_hide_valid_places_or_leak_into_summary():
    value = claim_envelope()
    message = value["output"]["choices"][0]["message"]
    answer = json.loads(message["content"])
    answer["summary"] = "未核验的地点"
    valid = answer["items"][0]
    answer["items"].extend(
        [
            {**valid, "sourceIndices": [2]},
            {**valid, "candidateId": "wrong-park"},
            {**valid, "speciesIds": ["foreign"]},
            {**valid, "sourceIndices": [0]},
        ]
    )
    message["content"] = json.dumps(answer)
    result = resolve(value)
    assert result["items"] == resolve(claim_envelope())["items"]
    assert [s["id"] for s in result["sources"]] == ["S1"]
    assert answer["summary"] not in result["summary"]


def test_all_claim_links_are_verified_before_limiting_mobile_display():
    def many_sources(item):
        item["sourceIndices"] = [1, 2, 3, 4, 5]
        item["evidence"][0]["sourceIndices"] = item["sourceIndices"]

    value = claim_envelope(many_sources)
    value["output"]["search_info"]["search_results"].extend(
        {"index": i, "url": f"https://example.org/{i}", "title": f"来源{i}"} for i in range(2, 6)
    )
    item = resolve(value)["items"][0]
    assert item["sourceIds"] == ["S1", "S2", "S3", "S4", "S5"]
    assert item["evidence"][0]["sourceIds"] == ["S1", "S2", "S3"]
    message = value["output"]["choices"][0]["message"]
    answer = json.loads(message["content"])
    answer["items"][0]["evidence"][0]["sourceIndices"][-1] = 6
    message["content"] = json.dumps(answer)
    with pytest.raises(ServiceError):
        resolve(value)


def test_claims_cite_only_retrieved_parent_sources_and_keep_time_meanings_separate():
    value = claim_envelope()
    source = value["output"]["search_info"]["search_results"][0]
    source.update(published_at="2026-12-08", url="https://example.org/2026/12/08/birds")
    result = resolve(value)
    assert result["items"][0]["evidence"] == [
        {
            "id": "evidence-0-0",
            "kind": "habitat",
            "text": "一般水域生境资料，不证明该地当天有鸟。",
            "speciesIds": ["duck"],
            "sourceIds": ["S1"],
        }
    ]
    assert result["sources"][0]["publishedAt"] is None
    assert result["sources"][0]["retrievedAt"] == RETRIEVED
    assert "latitude" not in result["items"][0]["evidence"][0]


@pytest.mark.parametrize(
    "field,value",
    [
        ("kind", "probability"),
        ("text", ""),
        ("text", " " * 10),
        ("text", "x" * 181),
        ("speciesIds", []),
        ("speciesIds", ["foreign"]),
        ("speciesIds", ["duck", "duck"]),
        ("sourceIndices", []),
        ("sourceIndices", [2]),
        ("sourceIndices", [1, 1]),
        ("sourceIndices", [True]),
        ("sourceIndices", ["1"]),
        ("coordinates", [40, 116]),
    ],
)
def test_invalid_claims_fail_instead_of_becoming_verified_evidence(field, value):
    with pytest.raises(ServiceError) as error:
        resolve(claim_envelope(lambda item: item["evidence"][0].update({field: value})))
    assert error.value.code == "FINDER_OUTPUT"


def test_a_real_tool_source_outside_the_parent_place_cannot_be_borrowed_by_a_claim():
    value = claim_envelope(lambda item: item["evidence"][0].update(sourceIndices=[2]))
    value["output"]["search_info"]["search_results"].append(
        {"index": 2, "url": "https://example.org/other", "title": "不同地点的资料"}
    )
    with pytest.raises(ServiceError):
        resolve(value)


def test_access_may_be_species_neutral_and_older_answers_keep_missing_claims_empty():
    result = resolve(claim_envelope(lambda item: item["evidence"][0].update(kind="access", speciesIds=[])))
    assert result["items"][0]["evidence"][0]["speciesIds"] == []
    assert resolve(envelope())["items"][0]["evidence"] == []
    with pytest.raises(ServiceError):
        resolve(claim_envelope(lambda item: item.update(evidence=item["evidence"] * 4)))


@pytest.mark.parametrize("window,strategy,freshness", [("all", "max", None), ("recent30", "turbo", 30)])
def test_only_recent_mode_enables_the_documented_turbo_freshness(monkeypatch, window, strategy, freshness):
    observed = {}

    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self, size):
            assert size == 180001
            return json.dumps(claim_envelope()).encode()

    def open_request(request, timeout):
        observed.update(json.loads(request.data))
        assert timeout == 45
        return Reply()

    monkeypatch.setattr(bird_finder, "build_opener", lambda *_: SimpleNamespace(open=open_request))
    bird_finder.provider_search(BusinessSettings(qwen_api_key="fixture-only"), {"sourceWindow": window})
    parameters = observed["parameters"]
    options = parameters["search_options"]
    assert options["search_strategy"] == strategy
    assert options.get("freshness") == freshness
    assert ("freshness" in options) == (window == "recent30")
    assert options["forced_search"] is True and options["enable_source"] is True
    assert parameters["max_tokens"] == 4000
    assert "fixture-only" not in json.dumps(observed)


def test_http_window_cache_isolation_capabilities_and_original_retrieval_receipt(tmp_path, monkeypatch):
    settings = BusinessSettings(
        database_path=tmp_path / "finder.sqlite",
        mobile_signing_key="1" * 64,
        qwen_api_key="fixture-only",
        allow_anonymous=False,
    )
    monkeypatch.setattr(bird_finder, "weather_at", lambda *_: {"available": False})
    calls = []
    with TestClient(create_app(settings)) as client:
        with client.app.state.community.transaction() as db:
            db.execute(
                "INSERT INTO taxa VALUES(?,?,?,?,?,?,?)",
                ("duck", "Aix galericulata", "鸳鸯", "Mandarin Duck", "Anatidae", 0, "fixture"),
            )
        client.app.state.bird_finder_upstream = lambda settings, context: (
            calls.append(context) or claim_envelope()
        )
        token = client.app.state.auth.issue("finder-owner")
        headers = {"Authorization": "Bearer " + token}
        caps = client.get("/api/v1/map/find-birds-capabilities", headers=headers)
        assert caps.json()["sourceFreshness"] == caps.json()["evidenceLedger"] == 1
        assert caps.headers["cache-control"] == "no-store" and calls == []
        body = {
            "version": 1,
            **ORIGIN,
            "date": datetime.now(BEIJING).date().isoformat(),
            "startHour": 8,
            "radius": 30,
            "speciesIds": ["duck"],
        }
        first = client.post("/api/v1/map/find-birds", json=body, headers=headers).json()
        recent = client.post(
            "/api/v1/map/find-birds", json={**body, "sourceWindow": "recent30"}, headers=headers
        ).json()
        assert first["sourceWindow"] == "all" and recent["sourceWindow"] == "recent30"
        assert len(calls) == 2 and calls[1]["sourceWindow"] == "recent30"
        cached = client.post(
            "/api/v1/map/find-birds", json={**body, "sourceWindow": "recent30"}, headers=headers
        )
        assert cached.json()["cached"] is True and len(calls) == 2
        assert cached.json()["sources"] == recent["sources"]
        assert recent["generatedAt"] == recent["sources"][0]["retrievedAt"]
        assert cached.headers["cache-control"] == "private, no-store"
        other = {"Authorization": "Bearer " + client.app.state.auth.issue("other-owner")}
        assert client.post("/api/v1/map/find-birds", json=body, headers=other).json()["cached"] is False
        assert len(calls) == 3
        assert (
            client.post(
                "/api/v1/map/find-birds", json={**body, "sourceWindow": "today"}, headers=headers
            ).status_code
            == 422
        )
        assert client.post("/api/v1/map/find-birds", json=body).status_code == 401
        assert len(calls) == 3
        with client.app.state.community.transaction() as db:
            db.execute("UPDATE taxa SET sensitive=1 WHERE id='duck'")
        protected = client.post(
            "/api/v1/map/find-birds", json={**body, "sourceWindow": "recent30"}, headers=headers
        )
        assert protected.status_code == 422 and protected.json()["error"]["code"] == "FINDER_PROTECTED"
        assert len(calls) == 3
