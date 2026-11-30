import argparse
import csv
import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import urlencode

from bird_business.field_guide import DATASET, fetch_bytes, media_candidate, observation_thumbnail
from bird_business.guide_gallery import download_url, pack_photo


def read_observations(db):
    scoped = "status='approved' AND channel IN ('map','post')"
    pool = {row[0]: [] for row in db.execute(f"SELECT DISTINCT species FROM publications WHERE {scoped}")}
    for species, display in db.execute(
        "SELECT species,display FROM publications WHERE owner='gbif' AND channel='map' "
        "AND status='approved' ORDER BY id"
    ):
        photo = json.loads(display).get("sourcePhoto")
        if photo and len(pool[species]) < 24:
            pool[species].append(photo)
    return pool


def search(scientific):
    for offset in (0, 30):
        query = urlencode(
            {
                "datasetKey": DATASET,
                "scientificName": scientific,
                "mediaType": "StillImage",
                "license": ["CC_BY_4_0", "CC0_1_0"],
                "limit": 30,
                "offset": offset,
            },
            doseq=True,
        )
        page = json.loads(fetch_bytes("https://api.gbif.org/v1/occurrence/search?" + query, 4_000_000))
        for record in page["results"]:
            for media in record.get("media", []):
                photo = media_candidate({**record, "media": [media]}, scientific)
                if photo:
                    yield photo
        if page["endOfRecords"]:
            break


def collect(scientific, observations, previous, directory, target):
    chosen = {}

    def add(photo):
        if not photo or photo["id"] in chosen:
            return
        path = directory / (photo["id"] + ".jpg")
        if not path.is_file():
            try:
                data = observation_thumbnail(download_url(photo))
            except (ValueError, OSError):
                return
            temporary = path.with_suffix(".part")
            temporary.write_bytes(data)
            temporary.replace(path)
        chosen[photo["id"]] = photo

    for photo in previous:
        add(photo)
    for candidate in observations:
        if len(chosen) >= target:
            break
        add(pack_photo(candidate))
    if len(chosen) < target:
        try:
            for candidate in search(scientific):
                add(pack_photo(candidate))
                if len(chosen) >= target:
                    break
        except (ValueError, OSError) as error:
            print(scientific, type(error).__name__, flush=True)
    return list(chosen.values())


def main():
    parser = argparse.ArgumentParser()
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--database", type=Path)
    source.add_argument("--observations", type=Path)
    default_catalog = Path(__file__).resolve().parents[1] / "config/catalog"
    parser.add_argument("--catalog", type=Path, default=default_catalog)
    parser.add_argument("--images", type=Path, required=True)
    parser.add_argument("--target", type=int, default=4, choices=range(1, 10))
    parser.add_argument("--workers", type=int, default=6, choices=range(1, 13))
    args = parser.parse_args()
    if args.observations:
        pool = json.loads(args.observations.read_text())
    else:
        with sqlite3.connect(args.database.resolve().as_uri() + "?mode=ro", uri=True) as db:
            pool = read_observations(db)
    with (args.catalog / "avilist_v2026_global.csv").open(encoding="utf-8-sig") as file:
        taxa = {
            row["species_id"]: row["scientific_name"]
            for row in csv.DictReader(file)
            if row["enabled"].lower() == "true"
        }
    args.images.mkdir(parents=True, exist_ok=True)
    manifest = args.catalog / "guide_gallery.json"
    previous = json.loads(manifest.read_text()) if manifest.exists() else {}
    selected = {species: previous.get(species, []) for species in pool if species in taxa}

    def save():
        temporary = manifest.with_suffix(".tmp")
        temporary.write_text(
            "{\n"
            + ",\n".join(
                json.dumps(key) + ":" + json.dumps(photos, ensure_ascii=False, separators=(",", ":"))
                for key, photos in sorted(selected.items())
                if photos
            )
            + "\n}\n",
            encoding="utf-8",
        )
        temporary.replace(manifest)

    with ThreadPoolExecutor(max_workers=args.workers) as workers:
        jobs = {
            workers.submit(collect, taxa[key], pool[key], selected[key], args.images, args.target): key
            for key in selected
        }
        for count, job in enumerate(as_completed(jobs), 1):
            selected[jobs[job]] = job.result()
            if count % 25 == 0:
                save()
                print(count, "of", len(jobs), flush=True)
    save()
    print(len(selected), "species,", sum(map(len, selected.values())), "photos", flush=True)


if __name__ == "__main__":
    main()
