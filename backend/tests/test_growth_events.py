import json

import pytest

from bird_business.community_store import CommunityStore
from bird_business.config import BusinessSettings
from bird_business.growth import progress


def row(db, owner, name="初次记录"):
    return next(r for r in progress(db, owner)["catalog"] if r["name"] == name)


def store(tmp_path):
    settings = BusinessSettings(database_path=tmp_path / "events.sqlite")
    return CommunityStore(settings.database_path, settings.catalog_path)


def insert(db, owner, ident="sight"):
    db.execute(
        "INSERT INTO sightings VALUES(?,?,?,?,?)",
        (ident, owner, ident, json.dumps({"species": "bird"}), "2020-01-01T00:00:00Z"),
    )


def test_actual_new_transition_uses_server_write_time_and_reads_do_not_retimestamp(tmp_path):
    s = store(tmp_path)
    owner = s.member("person")
    with s.transaction() as db:
        assert row(db, owner)["earnedAt"] is None
    with s.transaction() as db:
        insert(db, owner)
    with s.transaction() as db:
        first = row(db, owner)
        assert first["earned"] and first["earnedAtSource"] == "event"
        assert not first["earnedAt"].startswith("2020-01-01")
        stamp = first["earnedAt"]
        for _ in range(3):
            assert row(db, owner)["earnedAt"] == stamp
    s.db.close()
    s = store(tmp_path)
    with s.transaction() as db:
        assert row(db, owner)["earnedAt"] == stamp
    s.db.close()


def test_rollback_never_creates_a_phantom_unlock(tmp_path):
    s = store(tmp_path)
    owner = s.member("person")
    with pytest.raises(RuntimeError), s.transaction() as db:
        insert(db, owner)
        assert row(db, owner)["earnedAtSource"] == "event"
        raise RuntimeError("reject transaction")
    with s.transaction() as db:
        assert not row(db, owner)["earned"] and row(db, owner)["earnedAt"] is None
        assert not db.execute("SELECT 1 FROM badge_dirty").fetchone()
    s.db.close()


def test_first_recorded_unlock_survives_losing_and_regaining_eligibility(tmp_path):
    s = store(tmp_path)
    owner = s.member("person")
    with s.transaction() as db:
        insert(db, owner)
    with s.transaction() as db:
        stamp = row(db, owner)["earnedAt"]
        db.execute("DELETE FROM sightings WHERE owner=?", (owner,))
    with s.transaction() as db:
        assert not row(db, owner)["earned"]
        insert(db, owner, "new")
    with s.transaction() as db:
        assert row(db, owner)["earnedAt"] == stamp
    s.db.close()


def test_legacy_migration_keeps_existing_unlock_times_unknown_even_after_requalification(tmp_path):
    s = store(tmp_path)
    owner = s.member("legacy")
    s._growth_ready = False
    with s.transaction() as db:
        triggers = [
            r[0]
            for r in db.execute("SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'badge_%'")
        ]
        for name in triggers:
            db.execute("DROP TRIGGER " + name)
        for name in ["badge_event_schema", "badge_earned", "badge_dirty", "badge_eligibility"]:
            db.execute("DROP TABLE " + name)
        insert(db, owner)
    s.db.close()
    s = store(tmp_path)
    with s.transaction() as db:
        old = row(db, owner)
        assert old["earned"] and old["earnedAt"] is None and old["earnedAtSource"] == "unrecorded"
        db.execute("DELETE FROM sightings WHERE owner=?", (owner,))
    with s.transaction() as db:
        insert(db, owner, "again")
    with s.transaction() as db:
        assert row(db, owner)["earnedAt"] is None
    s.db.close()


def test_multirow_causal_transaction_awards_only_its_owner_and_retries_are_idempotent(tmp_path):
    s = store(tmp_path)
    owner = s.member("one")
    other = s.member("two")
    with s.transaction() as db:
        for i in range(5):
            insert(db, owner, str(i))
    with s.transaction() as db:
        five = row(db, owner, "五步足迹")
        assert five["earnedAtSource"] == "event"
        stamp = five["earnedAt"]
        assert row(db, other)["earnedAt"] is None
        db.execute("INSERT OR IGNORE INTO sightings VALUES('0',?,'0','{}','2099-01-01')", (owner,))
    with s.transaction() as db:
        assert row(db, owner, "五步足迹")["earnedAt"] == stamp
    s.db.close()


def test_uncommitted_threshold_and_noncausal_reads_do_not_award(tmp_path):
    s = store(tmp_path)
    owner = s.member("one")
    with s.transaction() as db:
        insert(db, owner)
        db.execute("DELETE FROM sightings WHERE owner=?", (owner,))
    with s.transaction() as db:
        assert not row(db, owner)["earned"] and row(db, owner)["earnedAt"] is None
        assert not db.execute("SELECT 1 FROM badge_earned WHERE owner=?", (owner,)).fetchone()
    s.db.close()
