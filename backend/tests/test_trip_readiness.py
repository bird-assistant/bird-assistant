from fastapi.testclient import TestClient

from bird_business.app import create_app
from bird_business.config import BusinessSettings


def test_trip_readiness_is_authenticated_uncached_and_does_not_call_qwen(tmp_path, monkeypatch):
    def forbidden(*_args, **_kwargs):
        raise AssertionError("readiness must never call a model")

    monkeypatch.setattr("bird_business.trip.run_harness", forbidden)
    settings = BusinessSettings(
        database_path=tmp_path / "ready.sqlite",
        mobile_signing_key="1" * 64,
        trip_api_key="private-test-key",
        allow_anonymous=False,
    )
    with TestClient(create_app(settings)) as client:
        route = "/api/v1/map/trip-capabilities"
        assert client.get(route).status_code == 401
        token = client.app.state.auth.issue("readiness-owner")
        response = client.get(route, headers={"Authorization": "Bearer " + token})
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
        assert response.json() == {
            "version": 1,
            "configured": True,
            "model": "qwen-plus",
            "budgetedLookups": 1,
            "diagnosticsVersion": 1,
            "privateOriginPrecision": 1,
            "minutePrecision": True,
            "ranges": [10, 30, 50, 80],
        }
        assert "private-test-key" not in response.text


def test_trip_readiness_does_not_claim_an_unconfigured_provider_is_ready(tmp_path):
    settings = BusinessSettings(
        database_path=tmp_path / "empty.sqlite",
        mobile_signing_key="1" * 64,
        allow_anonymous=False,
    )
    with TestClient(create_app(settings)) as client:
        token = client.app.state.auth.issue("readiness-owner")
        response = client.get("/api/v1/map/trip-capabilities", headers={"Authorization": "Bearer " + token})
        assert response.json()["configured"] is False
