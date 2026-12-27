import hashlib
import json
from types import SimpleNamespace
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError

from bird_business import place_labels
from bird_business.app import create_app
from bird_business.place_labels import PlaceLabels, PlacePoint, provider_label
from bird_common.errors import ServiceError


def settings(key="test-key", secret=""):
    return SimpleNamespace(tencent_map_key=SecretStr(key), tencent_map_secret=SecretStr(secret))


def point(**changes):
    return PlacePoint(latitude=40, longitude=116, system="GCJ-02", **changes)


def response(payload):
    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self, limit):
            assert limit == 64001
            return json.dumps(payload).encode()

    return Reply()


def test_optional_provider_makes_no_network_request_when_unconfigured(monkeypatch):
    monkeypatch.setattr(place_labels, "provider_label", lambda *_: pytest.fail("unexpected lookup"))
    result = PlaceLabels(settings("")).lookup("member", point())
    assert result == {"version": 1, "available": False, "code": "PLACE_NOT_CONFIGURED"}


def test_provider_uses_correct_system_bounded_read_signature_and_ignores_pois(monkeypatch):
    seen = []

    def open_request(request, timeout):
        assert timeout == 3
        parsed = urlsplit(request.full_url)
        assert parsed.scheme == "https" and parsed.netloc == "apis.map.qq.com"
        params = parse_qs(parsed.query)
        assert params["get_poi"] == ["0"]
        assert params["location"] == ["40.000000,116.000000"]
        query, sig = parsed.query.rsplit("&sig=", 1)
        assert sig == hashlib.md5((parsed.path + "?" + query + "test-secret").encode()).hexdigest()
        seen.append(params["coord_type"])
        return response(
            {
                "status": 0,
                "result": {
                    "address_component": {
                        "province": "北京市",
                        "city": "北京市",
                        "district": "海淀区",
                        "street": "不返回道路",
                    },
                    "ad_info": {"adcode": "110108"},
                    "pois": [{"title": "不能据此推断公园"}],
                },
            }
        )

    monkeypatch.setattr(place_labels, "build_opener", lambda handler: SimpleNamespace(open=open_request))
    result = provider_label(settings(secret="test-secret"), point())
    assert result["label"] == "北京市 · 海淀区"
    assert result["precision"] == "district" and result["scope"] == "selected-centre"
    assert "pois" not in result and "street" not in result and "latitude" not in result
    provider_label(settings(secret="test-secret"), PlacePoint(latitude=40, longitude=116, system="WGS84"))
    assert seen == [["5"], ["1"]]


@pytest.mark.parametrize(
    "payload",
    [
        [],
        {},
        {"status": 1},
        {"status": 0, "result": {"address_component": {}}},
        {"status": 0, "result": {"address_component": {"city": "bad\nlabel"}}},
    ],
)
def test_unusable_provider_results_do_not_invent_labels(monkeypatch, payload):
    monkeypatch.setattr(
        place_labels, "build_opener", lambda _: SimpleNamespace(open=lambda *_args, **_kw: response(payload))
    )
    with pytest.raises(ServiceError) as caught:
        provider_label(settings(), point())
    assert caught.value.code == "PLACE_PROVIDER"


def test_provider_failure_never_returns_key_or_secret_in_the_error(monkeypatch):
    def fail(*_args, **_kwargs):
        raise HTTPError("https://apis.map.qq.com/?key=private-test-key", 403, "private-test-key", {}, None)

    monkeypatch.setattr(place_labels, "build_opener", lambda _: SimpleNamespace(open=fail))
    with pytest.raises(ServiceError) as caught:
        provider_label(settings("private-test-key"), point())
    assert "private-test-key" not in str(caught.value) and caught.value.__suppress_context__


def test_success_cache_is_bounded_and_failures_are_retried(monkeypatch):
    calls = []

    def lookup(_settings, value):
        calls.append(value.latitude)
        return {"version": 1, "available": True, "label": "海淀区"}

    monkeypatch.setattr(place_labels, "provider_label", lookup)
    service = PlaceLabels(settings())
    assert service.lookup("one", point())["cached"] is False
    assert service.lookup("two", point())["cached"] is True
    assert len(calls) == 1
    for i in range(260):
        service.lookup(str(i), PlacePoint(latitude=20 + i / 1000, longitude=116, system="GCJ-02"))
    assert len(service.cache) == len(service.visits) == 256


def test_quota_concurrency_and_invalid_coordinate_bounds(monkeypatch):
    monkeypatch.setattr(place_labels, "provider_label", lambda *_: {"available": True})
    service = PlaceLabels(settings())
    for i in range(20):
        service.lookup("one", PlacePoint(latitude=20 + i / 1000, longitude=116, system="GCJ-02"))
    with pytest.raises(ServiceError) as caught:
        service.lookup("one", point())
    assert caught.value.code == "PLACE_QUOTA"
    for _ in range(4):
        assert service.slots.acquire(blocking=False)
    with pytest.raises(ServiceError) as caught:
        service.lookup("another", point())
    assert caught.value.code == "PLACE_BUSY"
    for latitude in (float("nan"), float("inf"), 91):
        with pytest.raises(ValidationError):
            PlacePoint(latitude=latitude, longitude=116, system="GCJ-02")


def test_http_route_exposes_only_readiness_without_requiring_a_model_call(business_settings):
    with TestClient(create_app(business_settings)) as client:
        result = client.post(
            "/api/v1/map/place-label", json={"latitude": 40, "longitude": 116, "system": "GCJ-02"}
        )
        assert result.status_code == 200
        assert result.json()["code"] == "PLACE_NOT_CONFIGURED"
        assert (
            client.post(
                "/api/v1/map/place-label", json={"latitude": 40, "longitude": 116, "system": "unknown"}
            ).status_code
            == 422
        )


def test_offline_labels_are_opt_in_and_do_not_override_tencent(monkeypatch):
    def unexpected():
        pytest.fail("no offline dependencies should load")

    monkeypatch.setattr(place_labels, "DistrictIndex", unexpected)
    configured = settings()
    configured.offline_districts = True
    assert PlaceLabels(configured).configured
    assert not PlaceLabels(settings(key="")).configured


def test_missing_optional_data_does_not_break_other_routes(monkeypatch, business_settings):
    def unavailable():
        raise ImportError("not installed")

    monkeypatch.setattr(place_labels, "DistrictIndex", unavailable)
    business_settings.offline_districts = True
    with TestClient(create_app(business_settings)) as client:
        assert client.get("/readyz").status_code == 200
        assert not client.get("/api/v1/map/find-birds-capabilities").json()["districtLookupConfigured"]


def test_offline_districts_do_not_enable_geocoding_or_send_coordinates(monkeypatch, business_settings):
    pytest.importorskip("fast_geocn")
    monkeypatch.setattr(place_labels, "build_opener", lambda *_: pytest.fail("external request"))
    business_settings.offline_districts = True
    with TestClient(create_app(business_settings)) as client:
        caps = client.get("/api/v1/map/find-birds-capabilities").json()
        assert caps["districtLookupConfigured"] is True
        assert caps["placeLookupConfigured"] is False
        url = "/api/v1/map/place-label"
        for latitude, longitude, system, label, code in (
            (39.999, 116.304, "GCJ-02", "北京市 · 海淀区", "110108"),
            (31.2304, 121.4737, "WGS84", "上海市 · 黄浦区", "310101"),
            (23.131, 113.324, "GCJ-02", "广东省 · 广州市 · 天河区", "440106"),
        ):
            query = dict(latitude=latitude, longitude=longitude, system=system)
            result = client.post(url, json=query).json()
            assert result["available"] and result["label"] == label and result["adcode"] == code
            assert result["precision"] == "district" and result["scope"] == "selected-centre"
            assert not result["cached"] and "离线" in result["source"]["provider"]
            assert not {"latitude", "longitude", "poi", "street"}.intersection(result)
            assert client.post(url, json=query).json()["cached"]
        miss = client.post(url, json=dict(latitude=0, longitude=0, system="WGS84")).json()
        assert not miss["available"] and miss["code"] == "PLACE_NOT_FOUND" and "district" not in miss


def test_tencent_failure_falls_back_to_offline_districts_when_enabled(monkeypatch):
    def fail(*_args, **_kwargs):
        raise ServiceError("PLACE_PROVIDER", "quota", 502)

    class FakeOffline:
        def lookup(self, p):
            return {
                "version": 1,
                "available": True,
                "label": "北京市 · 海淀区",
                "province": "北京市",
                "city": "北京市",
                "district": "海淀区",
                "adcode": "110108",
                "precision": "district",
                "scope": "selected-centre",
                "source": {"provider": "本地离线区划", "retrievedAt": "2026-12-27T00:00:00+00:00"},
            }

    monkeypatch.setattr(place_labels, "provider_label", fail)
    monkeypatch.setattr(place_labels, "DistrictIndex", FakeOffline)
    cfg = settings("live-key")
    cfg.offline_districts = True
    service = PlaceLabels(cfg)
    assert service.offline is None
    result = service.lookup("member", PlacePoint(latitude=39.999, longitude=116.304, system="GCJ-02"))
    assert result["available"] is True
    assert result["label"] == "北京市 · 海淀区"
    assert result["adcode"] == "110108"
    assert "离线" in result["source"]["provider"]
    assert result["cached"] is False
    # Subsequent lookup of the same point hits cache cleanly without re-failing.
    assert service.lookup("member", PlacePoint(latitude=39.999, longitude=116.304, system="GCJ-02"))["cached"]
    # Without offline_districts opt-in, Tencent errors still surface cleanly as 502.
    no_offline = settings("live-key")
    no_offline.offline_districts = False
    with pytest.raises(ServiceError) as caught:
        PlaceLabels(no_offline).lookup("member", point())
    assert caught.value.code == "PLACE_PROVIDER"
