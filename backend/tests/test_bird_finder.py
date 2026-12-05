import json
from datetime import datetime
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from bird_business.app import create_app
from bird_business.bird_finder import checked_sources, resolve_answer
from bird_business.config import BusinessSettings
from bird_business.place_names import public_locality
from bird_business.trip_advice import BEIJING
from bird_common.errors import ServiceError


def envelope(indices=None, candidate="P0"):
    return {
        "output": {
            "choices": [
                {
                    "finish_reason": "stop",
                    "message": {
                        "content": json.dumps(
                            {
                                "summary": "结合当季资料选择公共岸线观察。",
                                "items": [
                                    {
                                        "name": "北京海淀区颐和园",
                                        "candidateId": candidate,
                                        "reason": "网页提供季节与生境线索，历史记录不保证今天在场。",
                                        "timing": "根据所选时段与天气调整。",
                                        "uncertainty": "来源是历史资料，需要现场观察。",
                                        "sourceIndices": indices or [1],
                                    }
                                ],
                            }
                        )
                    },
                }
            ],
            "search_info": {
                "search_results": [
                    {
                        "index": 1,
                        "url": "https://www.forestry.gov.cn/example",
                        "title": "自然资料中的鸟类与生境",
                        "site_name": "国家林草局",
                    }
                ]
            },
        }
    }


def test_only_actual_provider_sources_can_be_cited_and_coordinates_are_application_owned():
    origin = {"latitude": 40.0, "longitude": 116.3}
    candidates = [{"id": "P0", "name": "北京颐和园", "point": origin}]
    result = resolve_answer(envelope(), candidates, origin, 30)
    assert result["items"][0]["name"] == "北京海淀区颐和园"
    assert result["items"][0]["latitude"] == 40
    assert result["items"][0]["sourceIds"] == ["S1"]
    assert result["sources"][0]["url"] == "https://www.forestry.gov.cn/example"
    with pytest.raises(ServiceError):
        resolve_answer(envelope([2]), candidates, origin, 30)
    with pytest.raises(ServiceError):
        resolve_answer(envelope(candidate="invented"), candidates, origin, 30)
    with pytest.raises(ServiceError):
        resolve_answer(envelope(), [{**candidates[0], "point": {"latitude": 1, "longitude": 1}}], origin, 30)


def test_empty_or_unusable_search_receipts_are_not_a_live_retrieval_success():
    with pytest.raises(ServiceError):
        checked_sources({})
    value = envelope()
    value["output"]["search_info"]["search_results"][0]["url"] = "javascript:alert(1)"
    with pytest.raises(ServiceError):
        checked_sources(value)


def test_unmapped_source_named_places_remain_readable_without_generated_coordinates():
    result = resolve_answer(envelope(candidate=""), [], {"latitude": 40, "longitude": 116}, 30)
    assert "latitude" not in result["items"][0]
    assert result["items"][0]["name"] == "北京海淀区颐和园"


def test_public_source_locality_retains_city_district_and_park_without_inventing_details():
    assert (
        public_locality({"stateProvince": "Beijing", "county": "Haidian", "locality": "Summer Palace"})
        == "北京 · 海淀区 · 颐和园"
    )
    assert public_locality({"stateProvince": "Beijing"}) == "北京"
    assert public_locality({"stateProvince": "Beijing", "municipality": "Beijing"}) == "北京"
    assert public_locality({"locality": "Unknown Wetland"}) == "Unknown Wetland"


def test_provider_request_forces_search_and_returns_receipts_without_following_redirects(monkeypatch):
    from bird_business import bird_finder

    observed = {}

    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self, limit):
            assert limit == 180001
            return json.dumps(envelope()).encode()

    def open_request(request, timeout):
        observed["url"] = request.full_url
        observed["payload"] = json.loads(request.data)
        assert timeout == 45
        return Reply()

    monkeypatch.setattr(bird_finder, "build_opener", lambda handler: SimpleNamespace(open=open_request))
    settings = BusinessSettings(qwen_api_key="test-only-secret")
    result = bird_finder.provider_search(settings, {"targets": [{"name": "鸳鸯"}]})
    assert checked_sources(result)[1]["id"] == "S1"
    assert observed["url"].startswith("https://dashscope.aliyuncs.com/api/v1/")
    parameters = observed["payload"]["parameters"]
    assert parameters["enable_search"] is True
    assert parameters["search_options"]["forced_search"] is True
    assert parameters["search_options"]["enable_source"] is True
    assert "test-only-secret" not in json.dumps(observed)


def test_authenticated_finder_combines_targets_weather_time_and_real_search_sources(tmp_path, monkeypatch):
    from bird_business import bird_finder

    calls = []
    settings = BusinessSettings(
        database_path=tmp_path / "find.sqlite",
        mobile_signing_key="1" * 64,
        qwen_api_key="test-only-secret",
        allow_anonymous=False,
    )
    monkeypatch.setattr(
        bird_finder,
        "weather_at",
        lambda *_: {
            "available": True,
            "hours": [{"hour": "08:00", "temp": 3, "wind": 2, "rain": 0}],
            "source": "MET Norway",
        },
    )
    with TestClient(create_app(settings)) as client:
        with client.app.state.community.transaction() as db:
            db.execute(
                "INSERT INTO taxa VALUES(?,?,?,?,?,?,?)",
                ("test-duck", "Aix galericulata", "鸳鸯", "Mandarin Duck", "Anatidae", 0, "test"),
            )
        client.app.state.bird_finder_upstream = lambda configuration, context: (
            calls.append(context) or envelope()
        )
        body = {
            "version": 1,
            "latitude": 40.012345,
            "longitude": 116.312345,
            "date": datetime.now(BEIJING).date().isoformat(),
            "startHour": 8,
            "startMinute": 30,
            "radius": 30,
            "speciesIds": ["test-duck"],
        }
        assert client.post("/api/v1/map/find-birds", json=body).status_code == 401
        assert calls == []
        token = client.app.state.auth.issue("finder-owner")
        headers = {"Authorization": "Bearer " + token}
        assert (
            client.get("/api/v1/map/find-birds-capabilities", headers=headers).json()["sourceCitations"]
            is True
        )
        assert calls == []
        reply = client.post("/api/v1/map/find-birds", json=body, headers=headers)
        assert reply.status_code == 200, reply.text
        assert reply.headers["cache-control"] == "no-store"
        assert reply.json()["evidenceMode"] == "retrieved-web-sources"
        assert calls[0]["targets"] == [{"id": "test-duck", "name": "鸳鸯"}]
        assert calls[0]["weather"]["available"] is True
        assert calls[0]["departure"].endswith("08:30:00+08:00")
        assert "historicalPublicRecords" in calls[0]
        assert calls[0]["origin"] == {"latitude": 40.0, "longitude": 116.3}
        assert calls[0]["originPrecision"] == "approximately-10km"
        assert "40.012345" not in json.dumps(calls[0])
        assert "116.312345" not in json.dumps(calls[0])
        assert "test-only-secret" not in reply.text
        invalid = client.post(
            "/api/v1/map/find-birds", json={**body, "speciesIds": ["test-duck", "test-duck"]}, headers=headers
        )
        assert invalid.status_code == 422
        assert len(calls) == 1


def test_candidate_coordinates_cannot_be_attached_to_a_different_named_park():
    origin = {"latitude": 40, "longitude": 116}
    with pytest.raises(ServiceError):
        resolve_answer(envelope(), [{"id": "P0", "name": "北京北海公园", "point": origin}], origin, 30)


@pytest.mark.parametrize("value", [[], None, {"search_info": []}, {"search_info": {"search_results": 3}}])
def test_malformed_search_receipts_fail_with_an_explicit_service_error(value):
    with pytest.raises(ServiceError):
        checked_sources(value)
