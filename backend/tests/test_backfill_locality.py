import json

import pytest

from bird_business.backfill_locality import apply, plan, rollback
from bird_business.community_store import CommunityStore, encode
from bird_business.config import BusinessSettings
from bird_business.import_community import DATASET, snapshot
from bird_business.place_names import public_locality


@pytest.fixture
def imported(tmp_path):
    settings = BusinessSettings(database_path=tmp_path / "import.sqlite")
    store = CommunityStore(settings.database_path, settings.catalog_path)
    record = {
        "key": 123,
        "datasetKey": DATASET,
        "species": "Passer montanus",
        "occurrenceStatus": "PRESENT",
        "license": "https://creativecommons.org/licenses/by/4.0/",
        "eventDate": "2026-11-01",
        "coordinateUncertaintyInMeters": 30,
        "decimalLatitude": 39.91,
        "decimalLongitude": 116.39,
        "stateProvince": "Beijing",
    }
    assert snapshot(store, [record, {**record, "key": 124}]) == 2
    yield store, {**record, "county": "Haidian", "locality": "Summer Palace"}
    store.db.close()


def rows(store):
    return [dict(row) for row in store.db.execute("SELECT * FROM publications ORDER BY id")]


def test_dry_run_apply_and_rollback_preserve_precision_licence_and_other_publications(imported):
    store, source = imported
    before = rows(store)
    reviewed = plan(store, [source])
    assert rows(store) == before and reviewed["summary"] == {"ready": 1}
    assert reviewed["changes"][0]["after"] == "北京 · 海淀区 · 颐和园"
    batch = apply(store, reviewed)
    after = rows(store)
    assert after[1] == before[1]
    assert {k: v for k, v in after[0].items() if k != "display"} == {
        k: v for k, v in before[0].items() if k != "display"
    }
    a, b = json.loads(after[0]["display"]), json.loads(before[0]["display"])
    assert {k: v for k, v in a.items() if k not in {"placeName", "placeNameProvenance"}} == {
        k: v for k, v in b.items() if k not in {"placeName", "placeNameProvenance"}
    }
    assert a["placeNameProvenance"]["coordinatePrecisionUnchanged"] is True
    assert rollback(store, batch) == 1 and rows(store) == before
    with pytest.raises(ValueError):
        rollback(store, batch)


@pytest.mark.parametrize(
    "change",
    [
        {"informationWithheld": "sensitive"},
        {"dataGeneralizations": "10km"},
        {"license": "all rights reserved"},
        {"datasetKey": "foreign"},
        {"species": "Other species"},
        {"eventDate": "2026-11-02"},
        {"occurrenceStatus": "ABSENT"},
        {"decimalLatitude": 41},
        {"coordinateUncertaintyInMeters": None},
        {"coordinateUncertaintyInMeters": True},
    ],
)
def test_backfill_skips_changed_identity_restrictions_and_coordinate_precision(imported, change):
    store, source = imported
    assert plan(store, [{**source, **change}])["changes"] == []


def test_existing_richer_or_manual_labels_and_moderation_are_preserved(imported):
    store, source = imported
    value = json.loads(rows(store)[0]["display"])
    value["placeName"] = "人工核对的公开区域"
    with store.transaction() as db:
        db.execute("UPDATE publications SET display=? WHERE id='gbif_123'", (encode(value),))
    assert plan(store, [source])["summary"] == {"preserve-existing-label": 1}
    with store.transaction() as db:
        db.execute("UPDATE publications SET status='rejected' WHERE id='gbif_123'")
    assert plan(store, [source])["summary"] == {"not-approved-import": 1}


def test_stale_plan_and_rollback_never_overwrite_a_later_edit(imported):
    store, source = imported
    reviewed = plan(store, [source])
    with store.transaction() as db:
        db.execute("UPDATE publications SET status='rejected' WHERE id='gbif_123'")
    with pytest.raises(ValueError, match="stale"):
        apply(store, reviewed)
    with store.transaction() as db:
        db.execute("UPDATE publications SET status='approved' WHERE id='gbif_123'")
    batch = apply(store, plan(store, [source]))
    value = json.loads(rows(store)[0]["display"])
    value["body"] = "later moderator edit"
    with store.transaction() as db:
        db.execute("UPDATE publications SET display=? WHERE id='gbif_123'", (encode(value),))
    with pytest.raises(ValueError, match="changed"):
        rollback(store, batch)
    assert json.loads(rows(store)[0]["display"])["body"] == "later moderator edit"


def test_plan_cannot_update_coordinates_or_unrelated_content(imported):
    store, source = imported
    reviewed = plan(store, [source])
    reviewed["changes"][0]["display"]["displayLocation"]["latitude"] = 0
    before = rows(store)
    with pytest.raises(ValueError, match="more than"):
        apply(store, reviewed)
    assert rows(store) == before
    with pytest.raises(ValueError, match="duplicate"):
        plan(store, [source, source])
    with pytest.raises(ValueError, match="at most"):
        plan(store, [source] * 201)


def test_locality_hierarchy_orders_county_before_municipality_without_guessing():
    assert (
        public_locality(
            {
                "stateProvince": "Beijing",
                "county": "Haidian",
                "municipality": "Some town",
                "locality": "Unknown wetland",
            }
        )
        == "北京 · 海淀区 · Some town · Unknown wetland"
    )


def test_apply_rechecks_protected_species_after_dry_run(imported):
    store, source = imported
    reviewed = plan(store, [source])
    with store.transaction() as db:
        db.execute(
            "UPDATE taxa SET sensitive=1 WHERE id=(SELECT species FROM publications WHERE id='gbif_123')"
        )
    with pytest.raises(ValueError, match="policy changed"):
        apply(store, reviewed)
    assert json.loads(rows(store)[0]["display"])["placeName"] == "北京"


def test_original_fetch_is_fixed_host_bounded_and_identity_checked(monkeypatch):
    from types import SimpleNamespace

    from bird_business import backfill_locality

    payload = {"key": 123}
    calls = []

    class Reply:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self, limit):
            assert limit == 500001
            return json.dumps(payload).encode()

    def request(req, timeout):
        calls.append(req.full_url)
        assert timeout == 8
        return Reply()

    monkeypatch.setattr(backfill_locality, "build_opener", lambda *_: SimpleNamespace(open=request))
    assert backfill_locality.fetch_original(123) == {"key": 123}
    assert calls == ["https://api.gbif.org/v1/occurrence/123"]
    payload["key"] = 124
    with pytest.raises(ValueError, match="identity"):
        backfill_locality.fetch_original(123)
    with pytest.raises(ValueError):
        backfill_locality.fetch_original("https://elsewhere.invalid")


def test_cli_input_defaults_to_dry_run_and_plan_file_cannot_be_overwritten(
    imported, tmp_path, monkeypatch, capsys
):
    import sys

    from bird_business import backfill_locality

    store, source = imported
    source_file, output = tmp_path / "source.json", tmp_path / "review.json"
    source_file.write_text(json.dumps([source]), encoding="utf-8")
    # CommunityStore exposes its connection, not a configuration; recover the actual SQLite filename.
    database = store.db.execute("PRAGMA database_list").fetchone()[2]
    settings = BusinessSettings(database_path=database)
    monkeypatch.setattr(backfill_locality, "BusinessSettings", lambda: settings)
    monkeypatch.setattr(sys, "argv", ["backfill", "--input", str(source_file), "--out", str(output)])
    before = rows(store)
    backfill_locality.main()
    assert rows(store) == before and json.loads(output.read_text())["summary"] == {"ready": 1}
    assert "Dry-run only" in capsys.readouterr().out
    with pytest.raises(FileExistsError):
        backfill_locality.main()
    assert rows(store) == before
