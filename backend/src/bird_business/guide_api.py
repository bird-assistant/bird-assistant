import json
from threading import BoundedSemaphore
from time import time

from fastapi import APIRouter, Response
from fastapi.responses import FileResponse

from bird_business.community import DB, taxon
from bird_business.community_store import missing
from bird_business.field_guide import fetch_reference, guide, read_data
from bird_business.guide_gallery import entries, entry_image, guide_photos
from bird_common.errors import ServiceError

router = APIRouter(prefix="/api/v1/species", tags=["field-guide"])
slots = BoundedSemaphore(3)


@router.get("/library/recorded")
def recorded_library(database: DB):
    photos = read_data(database.catalog_dir / "guide_photos.json")
    with database.transaction() as db:
        rows = db.execute(
            "SELECT t.id,t.name,t.english,t.scientific,t.family,observed.records,f.metadata "
            "FROM (SELECT coalesce(b.result,p.species) species,"
            "count(DISTINCT coalesce(p.sighting,p.preview,p.id)) records "
            "FROM publications p LEFT JOIN bird_polls b ON b.post=p.id "
            "WHERE p.status='approved' AND p.channel IN ('map','post') AND coalesce(b.result,p.species)!='' "
            "GROUP BY coalesce(b.result,p.species)) observed "
            "JOIN taxa t ON t.id=observed.species LEFT JOIN field_photos f ON f.species=t.id "
            "ORDER BY t.rowid"
        )
        items = []
        for row in rows:
            if row["id"] not in database.guide_orders:
                continue
            bird = dict(row)
            metadata = bird.pop("metadata")
            cover = photos.get(bird["id"]) or (json.loads(metadata) if metadata else None)
            gallery = guide_photos(database.catalog_dir, bird["id"], cover)
            photo = gallery[0] if gallery else {}
            items.append(
                {
                    **bird,
                    "order": database.guide_orders[bird["id"]],
                    "credit": photo.get("credit", ""),
                    "license": photo.get("license", ""),
                    "photoCount": len(gallery),
                }
            )
        return {"items": items, "source": "AviList v2026 · CC BY 4.0"}


@router.get("/{species}/reference")
def reference(species: str, database: DB):
    with database.transaction() as db:
        bird = taxon(db, species)
        wiki = read_data(database.catalog_dir / "guide_wikimedia.json").get(species)
        if wiki:
            return {"photo": guide_photos(database.catalog_dir, species, None)[0]}
        local = guide(database.catalog_dir, species)["photo"]
        if local:
            return {"photo": local}
        existing = db.execute(
            "SELECT metadata,checked FROM field_photos WHERE species=?", (species,)
        ).fetchone()
        if existing and existing["metadata"]:
            return {"photo": json.loads(existing["metadata"])}
        gallery = guide_photos(database.catalog_dir, species, None)
        if gallery:
            return {"photo": gallery[0]}
        if existing and existing["checked"] > time() - 86400 * 7:
            return {"photo": None}
    if not slots.acquire(blocking=False):
        raise ServiceError("GUIDE_BUSY", "参考图库繁忙，请稍后再试", 503)
    try:
        result = fetch_reference(bird["scientific"])
        with database.transaction() as db:
            metadata, jpeg = result if result else (None, None)
            db.execute(
                "INSERT INTO field_photos VALUES(?,?,?,?) ON CONFLICT(species) DO UPDATE SET "
                "metadata=excluded.metadata,jpeg=excluded.jpeg,checked=excluded.checked "
                "WHERE field_photos.metadata IS NULL",
                (species, json.dumps(metadata) if metadata else None, jpeg, time()),
            )
            saved = db.execute("SELECT metadata FROM field_photos WHERE species=?", (species,)).fetchone()[0]
        return {"photo": json.loads(saved) if saved else None}
    except (OSError, ValueError) as error:
        raise ServiceError("GUIDE_UNAVAILABLE", "参考图库暂不可用", 503) from error
    finally:
        slots.release()


@router.get("/{species}/photo")
def reference_photo(species: str, database: DB):
    gallery = entries(database.catalog_dir, species)
    if gallery and "thumbnail" in gallery[0]:
        return gallery_image(database, gallery[0])
    cover = legacy_photo(database, species)
    if cover is not None:
        return cover
    if gallery:
        return gallery_image(database, gallery[0])
    raise missing()


def legacy_photo(database, species):
    with database.transaction() as db:
        taxon(db, species)
        if guide(database.catalog_dir, species)["photo"]:
            return FileResponse(
                database.catalog_dir / "guide_images" / (species + ".jpg"), media_type="image/jpeg"
            )
        row = db.execute(
            "SELECT jpeg FROM field_photos WHERE species=? AND jpeg IS NOT NULL", (species,)
        ).fetchone()
        if row:
            return Response(
                row[0], media_type="image/jpeg", headers={"Cache-Control": "public,max-age=86400"}
            )
    return None


def gallery_image(database, entry):
    path = database.gallery_dir / (entry["id"] + ".jpg")
    headers = {"Cache-Control": "public,max-age=86400"}
    if path.is_file():
        return FileResponse(path, media_type="image/jpeg", headers=headers)
    if not slots.acquire(blocking=False):
        raise ServiceError("GUIDE_BUSY", "参考图库繁忙，请稍后再试", 503)
    try:
        return Response(entry_image(entry), media_type="image/jpeg", headers=headers)
    except (OSError, ValueError) as error:
        raise ServiceError("GUIDE_UNAVAILABLE", "参考照片暂不可用", 503) from error
    finally:
        slots.release()


@router.get("/{species}/photos/{photo_id}")
def gallery_photo(species: str, photo_id: str, database: DB):
    if photo_id == "cover":
        cover = legacy_photo(database, species)
        if cover is not None:
            return cover
        raise missing()
    for entry in entries(database.catalog_dir, species):
        if entry["id"] == photo_id:
            return gallery_image(database, entry)
    raise missing()
