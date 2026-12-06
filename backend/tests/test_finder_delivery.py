"""Public-name mapping, account-local reuse and forecast provenance contracts."""

import json
from datetime import datetime, timedelta
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from test_bird_finder import envelope

from bird_business import finder_cache, finder_places, trip_advice
from bird_business.app import create_app
from bird_business.bird_finder import SearchRequest
from bird_business.config import BusinessSettings
from bird_business.finder_cache import FinderResults
from bird_business.finder_places import FinderPlaceRequest, FinderPlaces, provider_place
from bird_business.trip_advice import BEIJING
from bird_common.errors import ServiceError


def request_body():
    return dict(
        version=1, name="北京市海淀区颐和园", latitude=40, longitude=116.3, radius=30, speciesIds=["duck"]
    )


def provider(monkeypatch, value):
    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self, limit):
            assert limit == 64001
            return value if isinstance(value, bytes) else json.dumps(value).encode()

    def opened(request, timeout):
        assert timeout == 3
        parsed = urlsplit(request.full_url)
        assert parsed.netloc == "apis.map.qq.com" and parsed.path == "/ws/geocoder/v1/"
        query = parse_qs(parsed.query)
        assert query["address"] == [request_body()["name"]] and query["policy"] == ["0"]
        return Reply()

    monkeypatch.setattr(finder_places, "build_opener", lambda *_: SimpleNamespace(open=opened))


def match():
    return {
        "status": 0,
        "result": {
            "title": "颐和园",
            "location": {"lat": 40, "lng": 116.27},
            "address_components": {"province": "北京市", "city": "北京市", "district": "海淀区"},
            "reliability": 9,
            "level": 9,
            "similarity": 0.99,
            "deviation": 50,
        },
    }


def test_provider_public_name_match_has_separate_spatial_meaning_and_no_secret(monkeypatch):
    provider(monkeypatch, match())
    result = provider_place(BusinessSettings(tencent_map_key="private-test-key"), request_body()["name"])
    assert result["available"] and result["latitude"] == 40
    assert result["spatialMeaning"] == "name-location-not-bird-presence"
    assert result["areaLabel"] == "北京市 · 海淀区"
    assert datetime.fromisoformat(result["source"]["retrievedAt"]).tzinfo
    assert "private-test-key" not in json.dumps(result)


@pytest.mark.parametrize(
    "field,value",
    [("reliability", 6), ("level", 8), ("similarity", 0.7), ("deviation", 2001), ("reliability", True)],
)
def test_ambiguous_matches_never_supply_coordinates(monkeypatch, field, value):
    raw = match()
    raw["result"][field] = value
    provider(monkeypatch, raw)
    assert provider_place(BusinessSettings(tencent_map_key="test"), request_body()["name"]) == {
        "available": False,
        "code": "FINDER_PLACE_AMBIGUOUS",
    }


@pytest.mark.parametrize("raw", [b"x" * 64001, [], {"status": True}, {"status": 0, "result": None}])
def test_provider_malformed_replies_fail_without_echoing_query_or_credentials(monkeypatch, raw):
    provider(monkeypatch, raw)
    with pytest.raises(ServiceError) as failure:
        provider_place(BusinessSettings(tencent_map_key="private-test-key"), request_body()["name"])
    assert "private-test-key" not in str(failure.value)


def test_lookup_cache_is_owner_local_rechecks_radius_and_limits_retries(monkeypatch):
    calls = []
    monkeypatch.setattr(
        finder_places,
        "provider_place",
        lambda *_: calls.append(1) or {"available": True, "latitude": 40, "longitude": 116.27},
    )
    service, body = (
        FinderPlaces(BusinessSettings(tencent_map_key="test")),
        FinderPlaceRequest(**request_body()),
    )
    assert not service.lookup("one", body)["cached"]
    assert service.lookup("one", body)["cached"] and len(calls) == 1
    assert not service.lookup("two", body)["cached"] and len(calls) == 2
    outside = body.model_copy(update={"latitude": 30})
    assert service.lookup("one", outside)["code"] == "FINDER_PLACE_OUTSIDE" and len(calls) == 2
    for _ in range(17):
        service.lookup("one", body)
    with pytest.raises(ServiceError):
        service.lookup("one", body)
    assert not FinderPlaces(BusinessSettings()).lookup("one", body)["available"]


def test_result_cache_is_copied_owner_scoped_and_expires(monkeypatch):
    clock = [10.0]
    monkeypatch.setattr(finder_cache, "monotonic", lambda: clock[0])
    body = SearchRequest(
        **{k: v for k, v in request_body().items() if k != "name"},
        date=datetime.now(BEIJING).date().isoformat(),
        startHour=8,
    )
    cache, raw = FinderResults(), {"items": [{"name": "original"}], "generatedAt": "unchanged"}
    cache.put("one", body, raw)
    raw["items"][0]["name"] = "mutated"
    result = cache.get("one", body)
    assert result["items"][0]["name"] == "original" and result["cached"]
    result["items"].clear()
    assert cache.get("one", body)["items"] and cache.get("two", body) is None
    assert cache.get("one", body.model_copy(update={"radius": 10})) is None
    clock[0] = 131
    assert cache.get("one", body) is None


def test_authenticated_routes_reuse_only_complete_results_and_recheck_protection(tmp_path, monkeypatch):
    from bird_business import bird_finder

    monkeypatch.setattr(bird_finder, "weather_at", lambda *_: {"available": False})
    settings = BusinessSettings(
        database_path=tmp_path / "finder.sqlite",
        mobile_signing_key="1" * 64,
        qwen_api_key="test",
        tencent_map_key="test",
        allow_anonymous=False,
    )
    with TestClient(create_app(settings)) as client:
        with client.app.state.community.transaction() as db:
            db.execute(
                "INSERT INTO taxa VALUES(?,?,?,?,?,?,?)",
                ("duck", "Aix galericulata", "鸳鸯", "Mandarin Duck", "Anatidae", 0, "test"),
            )
        calls = []
        client.app.state.bird_finder_upstream = lambda *_: calls.append(1) or envelope()
        body = {k: v for k, v in request_body().items() if k != "name"}
        body.update(date=datetime.now(BEIJING).date().isoformat(), startHour=8)
        headers = {"Authorization": "Bearer " + client.app.state.auth.issue("one")}
        route = "/api/v1/map/find-birds"
        assert client.post("/api/v1/map/find-birds-place", json=request_body()).status_code == 401
        first = client.post(route, json=body, headers=headers)
        assert first.is_success and not first.json()["cached"], first.text
        again = client.post(route, json=body, headers=headers)
        assert again.json()["cached"] and len(calls) == 1
        assert again.json()["generatedAt"] == first.json()["generatedAt"]
        assert client.post(route, json={**body, "forceRefresh": True}, headers=headers).is_success
        assert len(calls) == 2
        provider(monkeypatch, match())
        placed = client.post("/api/v1/map/find-birds-place", json=request_body(), headers=headers)
        assert placed.is_success and placed.json()["queryName"] == request_body()["name"]
        assert placed.headers["cache-control"] == "private, no-store"
        with client.app.state.community.transaction() as db:
            db.execute("UPDATE taxa SET sensitive=1 WHERE id='duck'")
        assert client.post(route, json=body, headers=headers).status_code == 422
        assert (
            client.post("/api/v1/map/find-birds-place", json=request_body(), headers=headers).status_code
            == 422
        )
        assert len(calls) == 2


def weather_row(at, *, rain=None, temp=3):
    data = {"instant": {"details": {"air_temperature": temp, "wind_speed": 2}}}
    if rain is not None:
        data["next_1_hours"] = {"details": {"precipitation_amount": rain}}
    return {"time": at, "data": data}


def test_forecast_has_actual_times_and_keeps_missing_hourly_rain_unknown(monkeypatch):
    start = datetime(2026, 12, 6, 8, tzinfo=BEIJING)
    rows = [
        weather_row((start + timedelta(hours=1)).isoformat(), rain=0),
        weather_row(start.isoformat()),
        weather_row(start.isoformat()),
        weather_row("2026-12-06T08:00:00"),
        weather_row(start.isoformat(), temp=True),
    ]
    raw = {"meta": {"updated_at": "2026-12-05T23:00:00Z"}, "timeseries": rows}
    monkeypatch.setattr(trip_advice, "forecast_grid", lambda *_: raw)
    result = trip_advice.weather_at({"latitude": 40, "longitude": 116}, start, 3)
    assert result["available"] and len(result["hours"]) == 2
    assert result["hours"][0]["rain"] is None and result["hours"][1]["rain"] == 0
    assert result["hours"][0]["at"] == start.isoformat()
    assert result["updated"].startswith("2026-12-05T23:00:00")
    raw["meta"]["units"] = {"air_temperature": "fahrenheit"}
    assert not trip_advice.weather_at({"latitude": 40, "longitude": 116}, start, 3)["available"]
