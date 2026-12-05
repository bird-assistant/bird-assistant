import json
from datetime import date, datetime

import pytest
from fastapi.testclient import TestClient
from test_bird_finder import envelope

from bird_business.app import create_app
from bird_business.bird_finder import checked_sources, resolve_answer
from bird_business.community_store import CommunityStore
from bird_business.config import BusinessSettings
from bird_business.finder_evidence import history, public_url
from bird_business.trip_advice import BEIJING
from bird_common.errors import ServiceError


@pytest.mark.parametrize(
    "url",
    [
        "http://localhost/x",
        "https://host.local/x",
        "https://127.0.0.1/x",
        "https://[::1]/x",
        "https://169.254.169.254/x",
        "https://a.org:999/x",
        "https://user:secret@a.org/x",
        "https://a.org/\nx",
        "https://a.org:abc/x",
    ],
)
def test_source_urls_cannot_name_internal_hosts_or_credentials(url):
    assert not public_url(url)


def test_source_classification_does_not_guess_publication_dates_from_url_or_retrieval():
    result = checked_sources(envelope())[1]
    assert result["kind"] == "government" and result["publishedAt"] is None
    value = envelope()
    value["output"]["search_info"]["search_results"].append(
        {"index": 1, "title": "Other", "url": "https://example.org/2026/12/05"}
    )
    with pytest.raises(ServiceError):
        checked_sources(value)
    with pytest.raises(ServiceError):
        checked_sources({"output": [1]})


def test_advice_cannot_claim_other_targets_and_unmapped_names_have_no_spatial_claim():
    value = envelope(candidate="")
    answer = json.loads(value["output"]["choices"][0]["message"]["content"])
    answer["items"][0]["speciesIds"] = ["foreign"]
    value["output"]["choices"][0]["message"]["content"] = json.dumps(answer)
    with pytest.raises(ServiceError):
        resolve_answer(value, [], {"latitude": 40, "longitude": 116}, 30, {"duck"})
    answer["items"][0]["speciesIds"] = ["duck"]
    value["output"]["choices"][0]["message"]["content"] = json.dumps(answer)
    item = resolve_answer(value, [], {"latitude": 40, "longitude": 116}, 30, {"duck"})["items"][0]
    assert item["spatialMeaning"] == "unmapped-source-name"
    assert item["pointSource"] is None and "latitude" not in item


def seed(db, key, lat, lon, day, *, status="approved", channel="map", species="duck"):
    db.execute(
        "INSERT INTO publications VALUES(?,'gbif',NULL,?,NULL,?,'{}',?,?,?,?,?)",
        (key, channel, status, species, lat, lon, day, "2026-12-05"),
    )


def test_history_filters_species_status_distance_future_and_antimeridian(tmp_path):
    settings = BusinessSettings(database_path=tmp_path / "history.sqlite")
    store = CommunityStore(settings.database_path, settings.catalog_path)
    with store.transaction() as db:
        seed(db, "visible", 0, -179.9, "2026-11-30")
        seed(db, "far", 0, -177, "2026-11-30")
        seed(db, "future", 0, -179.9, "2026-12-06")
        seed(db, "old", 0, -179.9, "2025-01-01")
        seed(db, "rejected", 0, -179.9, "2026-11-30", status="rejected")
        seed(db, "other", 0, -179.9, "2026-11-30", species="other")
        seed(db, "post", 0, -179.9, "2026-11-30", channel="post")
        result = history(db, "duck", {"latitude": 0, "longitude": 179.9}, 30, date(2026, 12, 5))
    assert result["records"] == 1 and result["months"][10] == 1
    assert result["latest"] == "2026-11-30" and result["meaning"] == "loaded-public-history-not-presence"
    store.db.close()


def test_history_read_cap_is_explicit_and_counts_are_not_a_probability(tmp_path, monkeypatch):
    from bird_business import finder_evidence

    monkeypatch.setattr(finder_evidence, "ROW_LIMIT", 2)
    settings = BusinessSettings(database_path=tmp_path / "limit.sqlite")
    store = CommunityStore(settings.database_path, settings.catalog_path)
    with store.transaction() as db:
        for i in range(3):
            seed(db, str(i), 40, 116, "2026-11-30")
        result = history(db, "duck", {"latitude": 40, "longitude": 116}, 30, date(2026, 12, 5))
    assert result["limited"] and result["records"] == 2 and "probability" not in result
    store.db.close()


def test_authenticated_context_needs_no_ai_key_and_hides_sensitive_place_evidence(tmp_path):
    settings = BusinessSettings(
        database_path=tmp_path / "context.sqlite", mobile_signing_key="1" * 64, allow_anonymous=False
    )
    with TestClient(create_app(settings)) as client:
        store = client.app.state.community
        with store.transaction() as db:
            db.execute(
                "INSERT INTO taxa VALUES(?,?,?,?,?,?,?)",
                ("test-duck", "Aix galericulata", "鸳鸯", "Mandarin Duck", "Anatidae", 0, "test"),
            )
            db.execute(
                "INSERT INTO taxa VALUES(?,?,?,?,?,?,?)",
                ("test-protected", "Protected species", "保护鸟", "Protected", "Test", 1, "test"),
            )
            seed(db, "history", 40, 116.3, datetime.now(BEIJING).date().isoformat(), species="test-duck")
        body = {
            "version": 1,
            "latitude": 40,
            "longitude": 116.3,
            "date": "2026-12-05",
            "startHour": 8,
            "radius": 30,
            "speciesIds": ["test-duck"],
        }
        assert client.post("/api/v1/map/find-birds-context", json=body).status_code == 401
        headers = {"Authorization": "Bearer " + client.app.state.auth.issue("evidence-owner")}
        reply = client.post("/api/v1/map/find-birds-context", json=body, headers=headers)
        assert reply.status_code == 200, reply.text
        assert reply.headers["cache-control"] == "private, no-store"
        result = reply.json()
        assert result["species"][0]["history"]["records"] == 1
        assert result["species"][0]["source"]["kind"] == "catalogue"
        assert result["places"] and all(
            p["meaning"] == "public-place-not-bird-presence" for p in result["places"]
        )
        protected = client.post(
            "/api/v1/map/find-birds-context", json={**body, "speciesIds": ["test-protected"]}, headers=headers
        ).json()
        assert protected["places"] == [] and protected["species"][0]["history"] is None
        assert (
            client.post(
                "/api/v1/map/find-birds-context", json={**body, "date": "2026-02-30"}, headers=headers
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/v1/map/find-birds-context",
                json={**body, "speciesIds": ["test-duck"] * 2},
                headers=headers,
            ).status_code
            == 422
        )
        assert (
            client.post(
                "/api/v1/map/find-birds-context", json={**body, "speciesIds": ["missing"]}, headers=headers
            ).status_code
            == 404
        )
