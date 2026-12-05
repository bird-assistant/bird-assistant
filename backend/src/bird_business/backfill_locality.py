"""Enrich imported GBIF labels without re-importing or refining public coordinates.

Dry-run first. Apply consumes the reviewed plan; rollback is optimistic and audited.
No snapshot operation is used: records absent from this bounded batch stay untouched.
"""

import argparse
import hashlib
import json
import re
import uuid
from collections import Counter
from pathlib import Path
from urllib.request import Request, build_opener

from bird_business.community_geo import display_point
from bird_business.community_store import CommunityStore, encode, now
from bird_business.config import BusinessSettings
from bird_business.import_community import DATASETS, LICENCES
from bird_business.place_names import chinese_place, public_locality
from bird_business.trip_harness import NoRedirect

LIMIT = 200
AUDIT = """CREATE TABLE IF NOT EXISTS locality_backfills(
 batch TEXT NOT NULL, publication TEXT NOT NULL, before_display TEXT NOT NULL,
 after_hash TEXT NOT NULL, created TEXT NOT NULL, rolled_back TEXT,
 PRIMARY KEY(batch,publication))"""


def digest(value):
    return hashlib.sha256(encode(value).encode()).hexdigest()


def fingerprint(row):
    return digest(
        {key: row[key] for key in ("owner", "channel", "status", "species", "lat", "lon", "day", "display")}
    )


def parts(label):
    return [chinese_place(part.strip()) for part in str(label).split(" · ") if part.strip()]


def propose(db, record):
    if not isinstance(record, dict) or type(record.get("key")) is not int or record["key"] < 1:
        return None, "invalid-source-key"
    row = db.execute("SELECT * FROM publications WHERE id=?", ("gbif_" + str(record["key"]),)).fetchone()
    if not row or row["owner"] != "gbif" or row["channel"] != "map" or row["status"] != "approved":
        return None, "not-approved-import"
    display = json.loads(row["display"])
    taxon = db.execute("SELECT * FROM taxa WHERE id=?", (row["species"],)).fetchone()
    licence = re.fullmatch(
        r"https?://creativecommons\.org/(publicdomain/zero/1\.0|licenses/by/4\.0)(?:/legalcode)?/?",
        record.get("license") or "",
    )
    if (
        not taxon
        or taxon["sensitive"]
        or record.get("species") != taxon["scientific"]
        or record.get("datasetKey") not in DATASETS
        or record.get("datasetKey") != display.get("dataset")
        or not licence
        or LICENCES[licence[1]] != display.get("licence")
        or record.get("informationWithheld")
        or record.get("dataGeneralizations")
        or record.get("occurrenceStatus") not in {"PRESENT", "DETECTED"}
        or display.get("sourceUrl") != "https://www.gbif.org/occurrence/" + str(record["key"])
        or str(record.get("eventDate", ""))[:10] != row["day"]
    ):
        return None, "source-or-policy-mismatch"
    try:
        uncertainty = record.get("coordinateUncertaintyInMeters")
        if uncertainty is not None and (
            type(uncertainty) not in (int, float) or not 0 <= uncertainty <= 10000
        ):
            return None, "source-coordinate-mismatch"
        precise = uncertainty is not None and uncertainty <= 1000
        point = display_point(
            {
                "latitude": float(record["decimalLatitude"]),
                "longitude": float(record["decimalLongitude"]),
                "system": "WGS84",
            },
            public=not precise,
        )
        if precise:
            point = {key: round(value, 2) for key, value in point.items()}
        if point != {"latitude": row["lat"], "longitude": row["lon"]}:
            return None, "source-coordinate-mismatch"
    except (KeyError, ValueError, TypeError, OverflowError):
        return None, "source-coordinate-mismatch"
    before, after = display.get("placeName", "公开区域"), public_locality(record)
    old, new = parts(before), parts(after)
    if old == new or after == "公开区域":
        return None, "no-richer-label"
    if before != "公开区域" and (len(new) <= len(old) or new[: len(old)] != old):
        return None, "preserve-existing-label"
    display["placeName"] = after
    display["placeNameProvenance"] = {
        "kind": "original-public-source",
        "sourceUrl": display["sourceUrl"],
        "sourceModified": record.get("modified"),
        "checkedAt": now(),
        "fields": {
            key: record[key][:120]
            for key in ("stateProvince", "county", "municipality", "locality")
            if isinstance(record.get(key), str) and record[key].strip()
        },
        "coordinatePrecisionUnchanged": True,
    }
    return {
        "id": row["id"],
        "expected": fingerprint(row),
        "before": before,
        "after": after,
        "display": display,
    }, "ready"


def plan(store, records):
    if not isinstance(records, list) or len(records) > LIMIT:
        raise ValueError("one batch must contain at most 200 source records")
    changes, reasons, seen = [], Counter(), set()
    with store.transaction() as db:
        for record in records:
            key = record.get("key") if isinstance(record, dict) else None
            if isinstance(key, int) and key in seen:
                raise ValueError("duplicate source record")
            if isinstance(key, int):
                seen.add(key)
            change, reason = propose(db, record)
            reasons[reason] += 1
            if change:
                changes.append(change)
    return {"version": 1, "created": now(), "changes": changes, "summary": dict(reasons)}


def apply(store, reviewed):
    changes = reviewed.get("changes")
    if reviewed.get("version") != 1 or not isinstance(changes, list) or len(changes) > LIMIT:
        raise ValueError("invalid reviewed plan")
    batch = "locality_" + uuid.uuid4().hex
    with store.transaction() as db:
        # Preflight the entire batch before creating its audit table or changing any row.
        originals = []
        for change in changes:
            row = db.execute("SELECT * FROM publications WHERE id=?", (change["id"],)).fetchone()
            if not row or fingerprint(row) != change["expected"]:
                raise ValueError("stale plan; regenerate before applying")
            taxon = db.execute("SELECT sensitive FROM taxa WHERE id=?", (row["species"],)).fetchone()
            if not taxon or taxon["sensitive"]:
                raise ValueError("species policy changed; regenerate plan")
            old, new = json.loads(row["display"]), change["display"]
            if (
                row["owner"] != "gbif"
                or row["channel"] != "map"
                or row["status"] != "approved"
                or {k: v for k, v in new.items() if k not in {"placeName", "placeNameProvenance"}}
                != {k: v for k, v in old.items() if k not in {"placeName", "placeNameProvenance"}}
                or new.get("placeName") != change["after"]
                or old.get("placeName", "公开区域") != change["before"]
            ):
                raise ValueError("plan changes more than the source place label")
            originals.append(row["display"])
        db.execute(AUDIT)
        for change, original in zip(changes, originals, strict=True):
            after = encode(change["display"])
            db.execute("UPDATE publications SET display=? WHERE id=?", (after, change["id"]))
            db.execute(
                "INSERT INTO locality_backfills VALUES(?,?,?,?,?,NULL)",
                (batch, change["id"], original, digest(after), now()),
            )
    return batch


def rollback(store, batch):
    with store.transaction() as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE name='locality_backfills'").fetchone():
            raise ValueError("unknown batch")
        rows = db.execute("SELECT * FROM locality_backfills WHERE batch=?", (batch,)).fetchall()
        if not rows or any(row["rolled_back"] for row in rows):
            raise ValueError("unknown or already rolled back batch")
        for row in rows:
            current = db.execute(
                "SELECT display FROM publications WHERE id=?", (row["publication"],)
            ).fetchone()
            if not current or digest(current["display"]) != row["after_hash"]:
                raise ValueError("record changed since backfill; review manually")
        for row in rows:
            db.execute(
                "UPDATE publications SET display=? WHERE id=?", (row["before_display"], row["publication"])
            )
        db.execute("UPDATE locality_backfills SET rolled_back=? WHERE batch=?", (now(), batch))
    return len(rows)


def fetch_original(key):
    if type(key) is not int or key < 1:
        raise ValueError("invalid occurrence key")
    request = Request(
        "https://api.gbif.org/v1/occurrence/" + str(key),
        headers={"User-Agent": "BirdAssistant/1.0 public locality backfill"},
    )
    with build_opener(NoRedirect()).open(request, timeout=8) as response:
        raw = response.read(500001)
    if len(raw) > 500000:
        raise ValueError("source response too large")
    record = json.loads(raw)
    if not isinstance(record, dict) or record.get("key") != key:
        raise ValueError("source identity mismatch")
    return record


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_mutually_exclusive_group(required=True)
    actions.add_argument("--input", type=Path, help="original GBIF JSON array (at most 200 records)")
    actions.add_argument(
        "--fetch", type=int, metavar="LIMIT", help="fetch at most LIMIT approved imports (1–200)"
    )
    actions.add_argument("--apply", type=Path, help="apply a previously reviewed dry-run JSON plan")
    actions.add_argument("--rollback", metavar="BATCH")
    parser.add_argument("--after", type=int, default=0, help="fetch keys after this GBIF occurrence key")
    parser.add_argument("--out", type=Path, help="write dry-run plan; required for input/fetch")
    args = parser.parse_args()
    if (args.input or args.fetch is not None) and not args.out:
        parser.error("dry-run requires --out; nothing will be changed")
    if args.fetch is not None and not 1 <= args.fetch <= LIMIT:
        parser.error("--fetch must be 1–200")
    settings = BusinessSettings()
    store = CommunityStore(settings.database_path, settings.catalog_path)
    try:
        if args.apply:
            print("Applied batch:", apply(store, json.loads(args.apply.read_text(encoding="utf-8"))))
        elif args.rollback:
            print("Restored labels:", rollback(store, args.rollback))
        else:
            if args.input:
                if args.input.stat().st_size > 20000000:
                    raise ValueError("source file too large")
                records = json.loads(args.input.read_text(encoding="utf-8"))
            else:
                with store.transaction() as db:
                    ids = [
                        row["id"]
                        for row in db.execute(
                            "SELECT id FROM publications WHERE owner='gbif' AND channel='map' "
                            "AND status='approved' AND CAST(substr(id,6) AS INTEGER)>? "
                            "ORDER BY CAST(substr(id,6) AS INTEGER) LIMIT ?",
                            (args.after, args.fetch),
                        )
                    ]
                records = [fetch_original(int(key.removeprefix("gbif_"))) for key in ids]
            reviewed = plan(store, records)
            with args.out.open("x", encoding="utf-8") as handle:
                json.dump(reviewed, handle, ensure_ascii=False, indent=2)
            print("Dry-run only:", json.dumps(reviewed["summary"]), "Plan:", args.out)
    finally:
        store.db.close()


if __name__ == "__main__":
    main()
