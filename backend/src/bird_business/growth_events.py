"""Record committed eligibility transitions, never the date somebody first opens a badge."""

import json

SCHEMA = """
CREATE TABLE IF NOT EXISTS badge_event_schema(version INTEGER PRIMARY KEY);
CREATE TABLE IF NOT EXISTS badge_eligibility(owner TEXT PRIMARY KEY,labels TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS badge_earned(owner TEXT NOT NULL,name TEXT NOT NULL,earned_at TEXT,
 PRIMARY KEY(owner,name));
CREATE TABLE IF NOT EXISTS badge_dirty(owner TEXT PRIMARY KEY,stamp TEXT NOT NULL);
"""


def install(db):
    from bird_business.growth import progress

    db.executescript(SCHEMA)
    if not db.execute("SELECT 1 FROM badge_event_schema WHERE version=1").fetchone():
        # A migration can establish what already qualifies, but cannot reconstruct when it did.
        for (owner,) in db.execute("SELECT id FROM members").fetchall():
            labels = progress(db, owner, events=False)["badges"]
            db.execute("INSERT OR REPLACE INTO badge_eligibility VALUES(?,?)", (owner, json.dumps(labels)))
            db.executemany(
                "INSERT OR IGNORE INTO badge_earned VALUES(?,?,NULL)", [(owner, name) for name in labels]
            )
        db.execute("INSERT INTO badge_event_schema VALUES(1)")
    db.execute("DELETE FROM badge_dirty")
    db.executescript("""
CREATE TRIGGER IF NOT EXISTS badge_new_member AFTER INSERT ON members BEGIN
 INSERT OR IGNORE INTO badge_eligibility VALUES(NEW.id,'[]');
END;
""")
    for table, owner in (
        ("sightings", "owner"),
        ("publications", "owner"),
        ("replies", "owner"),
        ("reactions", "owner"),
        ("bird_quiz", "owner"),
        ("profiles", "member"),
    ):
        for action, row in (("INSERT", "NEW"), ("UPDATE", "NEW"), ("DELETE", "OLD")):
            # These identifiers come only from the fixed table list above.
            db.executescript(f"""
CREATE TRIGGER IF NOT EXISTS badge_{table}_{action.lower()} AFTER {action} ON {table} BEGIN
 INSERT INTO badge_dirty VALUES({row}.{owner},strftime('%Y-%m-%dT%H:%M:%fZ','now'))
 ON CONFLICT(owner) DO UPDATE SET stamp=excluded.stamp;
END;
""")


def flush(db):
    from bird_business.growth import progress

    for row in db.execute(
        "SELECT d.owner,d.stamp,s.labels FROM badge_dirty d JOIN members m ON m.id=d.owner "
        "LEFT JOIN badge_eligibility s ON s.owner=d.owner"
    ).fetchall():
        owner, stamp, labels = row
        before = set(json.loads(labels)) if labels is not None else set()
        after = progress(db, owner, events=False)["badges"]
        for name in set(after) - before:
            # A legacy NULL record deliberately stays unknown after losing/regaining a badge.
            db.execute("INSERT OR IGNORE INTO badge_earned VALUES(?,?,?)", (owner, name, stamp))
        db.execute(
            "INSERT INTO badge_eligibility VALUES(?,?) ON CONFLICT(owner) "
            "DO UPDATE SET labels=excluded.labels",
            (owner, json.dumps(after)),
        )
    db.execute("DELETE FROM badge_dirty")


def dates(db, owner):
    flush(db)
    return dict(db.execute("SELECT name,earned_at FROM badge_earned WHERE owner=?", (owner,)))
