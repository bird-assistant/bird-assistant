from __future__ import annotations

import json
import sqlite3
from datetime import UTC, datetime, timedelta
from io import BytesIO
from math import isfinite
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request, Response, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from bird_business.bird_polls import poll_summary, resolve_poll, retract_vote, vote
from bird_business.chat_cards import history_line, same_card, save_card, shared_photo
from bird_business.chat_metadata import FEATURES as CHAT_FEATURES
from bird_business.chat_metadata import same_reply, save_reply, set_reaction
from bird_business.chat_push import enqueue_reminders, muted
from bird_business.community_geo import display_point
from bird_business.community_models import (
    MAX_POST_IMAGES,
    MAX_POST_JOURNALS,
    Adopt,
    BirdChoice,
    Decision,
    Message,
    MessageReaction,
    ObservationText,
    PostByline,
    PostRevision,
    Preview,
    Reply,
    Report,
    Sighting,
    Submit,
)
from bird_business.community_store import (
    CommunityStore,
    blocked,
    encode,
    identifier,
    member_card,
    missing,
    now,
    one,
    relationship,
    uid,
)
from bird_business.field_guide import field_marks, guide, observation_thumbnail
from bird_business.growth import progress
from bird_business.guide_gallery import guide_photos
from bird_common.auth import Principal, require_principal
from bird_common.errors import ServiceError

router = APIRouter(tags=["field-community"])
ROOT = "/api/v1/community"


def store(request: Request) -> CommunityStore:
    return request.app.state.community


def member(request: Request, principal: Annotated[Principal, Depends(require_principal)]) -> str:
    return store(request).member(principal.subject)


def public_reader(request: Request) -> str | None:
    if request.headers.get("authorization") or request.headers.get("x-api-key"):
        return store(request).member(request.app.state.auth.verify_request(request).subject)
    return None


DB = Annotated[CommunityStore, Depends(store)]
Member = Annotated[str, Depends(member)]
Limit = Annotated[int, Query(ge=1, le=100)]


def conflict():
    return ServiceError("CONFLICT", "request conflicts with existing record", 409)


def limited(db, table, column, owner, maximum):
    start = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
    if (
        db.execute(f"SELECT count(*) FROM {table} WHERE {column}=? AND created>?", (owner, start)).fetchone()[
            0
        ]
        >= maximum
    ):
        raise ServiceError("RATE_LIMIT", "try again later", 429)


def taxon(db, species):
    return dict(one(db, "SELECT * FROM taxa WHERE id=?", species)) if species else {}


def species_name(row):
    return row.get("name") or row.get("english") or row.get("scientific") or "待鉴定"


@router.get("/api/v1/species")
def search_species(
    database: DB,
    q: Annotated[str, Query(max_length=128)] = "",
    limit: Limit = 30,
    featured: bool = False,
    offset: Annotated[int, Query(ge=0, le=100000)] = 0,
):
    with database.transaction() as db:
        q = q.strip()
        escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        args = dict(q=q, contains="%" + escaped + "%", prefix=escaped + "%", limit=limit, offset=offset)
        where = (
            " WHERE name LIKE :contains ESCAPE '\\' OR scientific LIKE :contains ESCAPE '\\' "
            "OR english LIKE :contains ESCAPE '\\'"
        )
        total = db.execute("SELECT count(*) FROM taxa" + where, args).fetchone()[0]
        rows = db.execute(
            "SELECT * FROM taxa"
            + where
            + " ORDER BY (:q!='' AND name=:q COLLATE NOCASE) DESC,(name LIKE :prefix ESCAPE '\\') DESC,"
            "(english LIKE :prefix ESCAPE '\\') DESC,(name!='') DESC,name COLLATE NOCASE,"
            "english COLLATE NOCASE,scientific COLLATE NOCASE,id LIMIT :limit OFFSET :offset",
            args,
        )
        items = [dict(row) for row in rows]
        result = {
            "items": items,
            "total": total,
            "offset": offset,
            "hasMore": offset + len(items) < total,
            "source": "AviList v2026 · CC BY 4.0",
        }
        if featured and not q:
            examples = db.execute(
                "SELECT id,name,english FROM taxa WHERE scientific IN (?,?,?,?) ORDER BY name",
                ("Passer montanus", "Passer domesticus", "Parus major", "Cyanistes caeruleus"),
            )
            result["featured"] = [
                {**dict(bird), "photo": guide(database.catalog_dir, bird["id"])["photo"]} for bird in examples
            ]
        return result


@router.get("/api/v1/species/{species}")
def species_detail(species: str, database: DB):
    with database.transaction() as db:
        return {
            **guide_record(db, database, species),
            "source": "AviList v2026 · CC BY 4.0",
            "features": {"speciesPosts": True},
            "records": [
                public(row)
                for row in db.execute(
                    "SELECT * FROM publications WHERE status='approved' AND "
                    "(species=? OR id IN (SELECT post FROM bird_polls WHERE result=?)) "
                    "ORDER BY created DESC LIMIT 60",
                    (species, species),
                )
            ],
        }


def guide_record(db, database, species):
    bird = taxon(db, species)
    profile = guide(database.catalog_dir, species)
    if not profile["photo"]:
        cached = db.execute("SELECT metadata FROM field_photos WHERE species=?", (species,)).fetchone()
        if cached and cached[0]:
            profile["photo"] = json.loads(cached[0])
    profile["photos"] = guide_photos(database.catalog_dir, species, profile["photo"])
    profile["photo"] = next(iter(profile["photos"]), None)
    code = database.ebird_codes.get(species)
    if code and len(profile["photos"]) < 3:
        profile["externalGallery"] = (
            "https://search.macaulaylibrary.org/catalog?mediaType=photo&taxonCode=" + code
        )
    return {
        **bird,
        "order": database.guide_orders.get(species, ""),
        "guide": {**profile, **field_marks(bird["scientific"])},
    }


@router.get("/api/v1/species/{species}/guide")
def identification_guide(species: str, database: DB):
    with database.transaction() as db:
        return guide_record(db, database, species)


@router.get("/api/v2/observations/by-reference/{reference}")
def find_observation(reference: str, database: DB, owner: Member):
    with database.transaction() as db:
        row = db.execute("SELECT id FROM sightings WHERE owner=? AND ref=?", (owner, reference)).fetchone()
        return {"id": row[0] if row else None, "channels": channel_status(db, row[0], owner) if row else []}


def channel_status(db, record, owner):
    rows = db.execute(
        "SELECT p.id,p.channel,p.status,p.created,coalesce(f.reason,'') reason "
        "FROM publications p LEFT JOIN review_feedback f ON f.target=p.id "
        "WHERE p.sighting=? AND p.owner=? ORDER BY p.created DESC,p.id",
        (record, owner),
    )
    return [dict(row) for row in rows]


@router.get("/api/v1/species/{species}/places")
def species_places(
    species: str,
    database: DB,
    startDate: str = "",
    endDate: str = "",
    origin: Literal["all", "local", "external"] = "all",
    sort: Literal["recent", "distance"] = "recent",
    latitude: Annotated[float | None, Query(ge=-90, le=90)] = None,
    longitude: Annotated[float | None, Query(ge=-180, le=180)] = None,
    limit: Limit = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    if (latitude is None) != (longitude is None) or (sort == "distance" and latitude is None):
        raise ServiceError("INVALID_REFERENCE", "距离排序需要完整的地图参考点", 422)
    with database.transaction() as db:
        taxon(db, species)
        filters = """ FROM publications WHERE channel='map' AND status='approved' AND species=:species
            AND lat IS NOT NULL AND lon IS NOT NULL AND (:start='' OR day>=:start)
            AND (:end='' OR (day!='' AND day<=:end)) AND (:origin='all' OR
            (:origin='external' AND owner='gbif') OR (:origin='local' AND owner!='gbif')) GROUP BY lat,lon"""
        args = dict(
            species=species,
            start=startDate,
            end=endDate,
            origin=origin,
            limit=limit,
            offset=offset,
            latitude=latitude,
            longitude=longitude,
        )
        order = "km,latest DESC,lat,lon" if sort == "distance" else "latest DESC,km,lat,lon"
        count, records = db.execute(
            "SELECT count(*),coalesce(sum(n),0) FROM (SELECT count(*) n" + filters + ")", args
        ).fetchone()
        rows = db.execute(
            "SELECT lat,lon,count(*) n,max(day) latest,min(json_extract(display,'$.placeName')) label,"
            "json_group_array(DISTINCT json_extract(display,'$.placeName')) labels,"
            " distance_km(lat,lon,:latitude,:longitude) km"
            + filters
            + " ORDER BY "
            + order
            + " LIMIT :limit OFFSET :offset",
            args,
        )
        return {
            "sort": sort,
            "placeCount": count,
            "recordCount": records,
            "items": [
                {
                    "id": f"{row['lat']},{row['lon']}",
                    "placeName": row["label"],
                    "placeNames": [
                        name for name in json.loads(row["labels"]) if isinstance(name, str) and name
                    ][:8],
                    "latest": row["latest"],
                    "km": round(row["km"], 1) if row["km"] is not None else None,
                    "records": row["n"],
                    "displayLocation": {"latitude": row["lat"], "longitude": row["lon"]},
                }
                for row in rows
            ],
        }


def capture_number(capture, key):
    try:
        value = float(capture[key])
        return value if isfinite(value) else None
    except (KeyError, TypeError, ValueError, OverflowError, ZeroDivisionError):
        return None


def photo_type(data: bytes) -> str:
    # Only sanitized encodings from decode_photo enter the photo store.
    return "image/png" if data.startswith(b"\x89PNG\r\n\x1a\n") else "image/jpeg"


def decode_photo(file: UploadFile, *, keep_alpha: bool = False):
    if file.size and file.size > 24 * 1024 * 1024:
        raise ServiceError("IMAGE_TOO_LARGE", "image too large", 413)
    try:
        with Image.open(file.file, formats=["JPEG", "PNG", "WEBP"]) as source:
            if source.width * source.height > 52_000_000:
                raise ServiceError("IMAGE_TOO_LARGE", "image too large", 413)
            exif = source.getexif()
            capture = exif.get_ifd(34665)
            bias, flash = capture_number(capture, 37380), capture_number(capture, 37385)
            camera = {
                key: str(value)[:100]
                for key, value in {
                    "resolution": f"{source.width} × {source.height} px",
                    "lens": capture.get(42036),
                    "whiteBalance": {0: "AWB", 1: "手动"}.get(capture.get(41987)),
                    "exposureBias": f"{bias:+.2f} EV" if bias is not None else None,
                    "metering": {
                        1: "平均测光",
                        2: "中央重点",
                        3: "点测光",
                        4: "多点",
                        5: "评价测光",
                        6: "局部测光",
                    }.get(capture.get(37383)),
                    "flash": ("已闪光" if int(flash) & 1 else "未闪光")
                    if flash is not None and flash >= 0 and flash.is_integer()
                    else None,
                    "make": exif.get(271),
                    "model": exif.get(272),
                    "exposure": capture.get(33434),
                    "aperture": capture.get(33437),
                    "iso": capture.get(34855),
                    "focal": capture.get(37386),
                }.items()
                if value is not None
            }
            source.draft("RGB", (2000, 2000))
            image = ImageOps.exif_transpose(source)
            alpha = keep_alpha and ("A" in image.getbands() or "transparency" in image.info)
            image = image.convert("RGBA" if alpha else "RGB")
            image.thumbnail((1600, 1600))
            output = BytesIO()
            if alpha and image.getextrema()[3][0] < 255:
                # Strip container metadata and hidden colour from transparent pixels.
                clean = Image.new("RGBA", image.size)
                clean.alpha_composite(image)
                clean.save(output, "PNG", compress_level=3)
            else:
                image.convert("RGB").save(output, "JPEG", quality=85, exif=b"")
    except (OSError, ValueError, SyntaxError, UnidentifiedImageError, Image.DecompressionBombError):
        raise ServiceError("INVALID_IMAGE", "cannot decode image", 422) from None
    return output.getvalue(), camera


@router.post(ROOT + "/media", status_code=201)
def upload(file: UploadFile, request: Request, database: DB, owner: Member):
    from bird_business.media_studio_store import guard_upload

    guard_upload(request, owner)
    data, camera = decode_photo(file, keep_alpha=True)
    photo = identifier(owner, data)
    with database.transaction() as db:
        if not db.execute("SELECT 1 FROM photos WHERE id=?", (photo,)).fetchone():
            limited(db, "photos", "owner", owner, 30)
            db.execute("INSERT INTO photos VALUES(?,?,?,?,?)", (photo, owner, data, encode(camera), now()))
    return {"id": photo, "camera": camera}


@router.get(ROOT + "/media/{photo}")
def owner_photo(photo: str, database: DB, owner: Member):
    with database.transaction() as db:
        jpeg = one(db, "SELECT jpeg FROM photos WHERE id=? AND owner=?", photo, owner)[0]
    return Response(
        jpeg,
        media_type=photo_type(jpeg),
        headers={
            "Cache-Control": "private, no-store",
            "Vary": "Authorization",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/api/v2/observations", status_code=201)
@router.put("/api/v2/observations/by-reference/{reference}")
def save_sighting(body: Sighting, database: DB, owner: Member, reference: str | None = None):
    if reference is not None and reference != body.reference:
        raise conflict()
    payload = body.model_dump(mode="json")
    payload["mapPoint"] = display_point(payload["point"], False) if body.point else None
    with database.transaction() as db:
        taxon(db, body.species)
        if body.media:
            media = one(db, "SELECT camera FROM photos WHERE id=? AND owner=?", body.media, owner)
            payload["camera"].update(json.loads(media["camera"]))
        existing = db.execute(
            "SELECT * FROM sightings WHERE owner=? AND ref=?", (owner, body.reference)
        ).fetchone()
        if existing:
            if existing["payload"] != encode(payload):
                if reference is None:
                    raise conflict()
                db.execute("UPDATE sightings SET payload=? WHERE id=?", (encode(payload), existing["id"]))
                invalidate_previews(db, existing["id"])
            return {"id": existing["id"]}
        limited(db, "sightings", "owner", owner, 100)
        record = uid("obs")
        db.execute(
            "INSERT INTO sightings VALUES(?,?,?,?,?)", (record, owner, body.reference, encode(payload), now())
        )
        return {"id": record}


def invalidate_previews(db, record):
    db.execute(
        "DELETE FROM previews WHERE sighting=? AND NOT EXISTS "
        "(SELECT 1 FROM publications WHERE preview=previews.id)",
        (record,),
    )


@router.get("/api/v2/observations")
def my_observations(
    database: DB,
    owner: Member,
    limit: Limit = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    versions: bool = False,
):
    with database.transaction() as db:
        rows = db.execute(
            "SELECT s.id,s.payload,COALESCE(NULLIF(t.name,''),NULLIF(t.english,''),"
            "t.scientific,'待鉴定观察') speciesName "
            "FROM sightings s LEFT JOIN taxa t ON t.id=json_extract(s.payload,'$.species') "
            "WHERE s.owner=? ORDER BY s.created DESC,s.id LIMIT ? OFFSET ?",
            (owner, limit, offset),
        )
        return {
            "items": [
                {
                    "id": row["id"],
                    "speciesName": row["speciesName"],
                    **json.loads(row["payload"]),
                    **({"editVersion": _version(row)} if versions else {}),
                }
                for row in rows
            ]
        }


def _version(row):
    return identifier(row["id"], row["payload"].encode())


def _current_copy(db, record, owner, revision):
    row = one(db, "SELECT id,payload FROM sightings WHERE id=? AND owner=?", record, owner)
    if _version(row) != revision:
        raise conflict()
    return row["payload"]


@router.put("/api/v2/observations/{record}/text")
def change_observation_text(record: str, body: ObservationText, database: DB, owner: Member):
    """Edit exactly the version reviewed. A missing sighting is never recreated."""
    with database.transaction() as db:
        previous = _current_copy(db, record, owner, body.revision)
        payload = json.loads(previous)
        value = encode({**payload, "place": body.place, "note": body.note})
        changed = db.execute(
            "UPDATE sightings SET payload=? WHERE owner=? AND id=? AND payload=?",
            (value, owner, record, previous),
        )
        if not changed.rowcount:
            raise conflict()
        if previous != value:
            invalidate_previews(db, record)
        return {"id": record, "editVersion": identifier(record, value.encode())}


@router.delete("/api/v2/observations/{record}", status_code=204)
def remove_observation(
    record: str, database: DB, owner: Member, revision: Annotated[str, Query(pattern=r"^[a-f0-9]{64}$")]
):
    with database.transaction() as db:
        previous = _current_copy(db, record, owner, revision)
        # Check dependencies in the same write statement. Do not remove a post,
        # a shared photo, or the community identification history as a side effect.
        removed = db.execute(
            "DELETE FROM sightings WHERE id=? AND owner=? AND payload=? "
            "AND NOT EXISTS (SELECT 1 FROM publications WHERE sighting=? AND status!='withdrawn') "
            "AND NOT EXISTS (SELECT 1 FROM identifications WHERE sighting=?)",
            (record, owner, previous, record, record),
        )
        if not removed.rowcount:
            raise conflict()
        invalidate_previews(db, record)
        db.execute("UPDATE publications SET sighting=NULL WHERE sighting=? AND status='withdrawn'", (record,))
    return Response(status_code=204)


@router.get("/api/v2/observations/{record}/photo")
def private_photo(record: str, database: DB, owner: Member):
    with database.transaction() as db:
        row = one(
            db,
            "SELECT jpeg FROM photos JOIN sightings ON photos.id=json_extract(payload,'$.media') "
            "WHERE sightings.id=? AND sightings.owner=? AND photos.owner=?",
            record,
            owner,
            owner,
        )
        return Response(row[0], media_type=photo_type(row[0]), headers={"Cache-Control": "private, no-store"})


@router.get(ROOT + "/capabilities")
def publication_capabilities(request: Request):
    from bird_business.post_clips import enabled

    return {
        **CHAT_FEATURES,
        "mapSelectedLocation": 1,
        "dailyCheckIn": 1,
        "groupMessagePreview": 1,
        "groupAvatars": 1,
        "groupEvents": 1,
        "groupRename": 1,
        "replyMedia": 1,
        "postAuthorBio": 1,
        "mediaStudio": 1,
        "postGallery": 1,
        "postClips": int(enabled(request.app.state.settings)),
        "bookPosts": 1,
        "maxImages": MAX_POST_IMAGES,
        "maxJournals": MAX_POST_JOURNALS,
    }


def clip_features(request):
    from bird_business.post_clips import enabled

    return {"postClips": enabled(request.app.state.settings)}


def gallery_metadata(image):
    return {key: value for key, value in image.items() if key != "media"}


@router.post(ROOT + "/previews")
def preview(body: Preview, request: Request, database: DB, owner: Member):
    return build_preview(body, request, database, owner)


def build_preview(body: Preview, request: Request, database: DB, owner: Member, *, manual_only=False):
    if body.media_owner is not None:
        from bird_business.media_studio_store import expected_owner

        expected_owner(body.media_owner, owner)
    if body.clip or body.clips:
        from bird_business.post_clips import require_enabled

        require_enabled(request.app.state.settings)
    with database.transaction() as db:
        sighting = (
            json.loads(
                one(db, "SELECT payload FROM sightings WHERE id=? AND owner=?", body.sighting, owner)[
                    "payload"
                ]
            )
            if body.sighting
            else {}
        )
        species = taxon(db, sighting.get("species") or body.species)
        citation = None
        if body.external:
            source = one(
                db,
                "SELECT species,display FROM publications WHERE id=? AND owner='gbif' AND status='approved'",
                body.external,
            )
            citation = body.external
            if not species:
                species = taxon(db, source["species"])
        point = sighting.get("point")
        if body.identification_help and (species or body.external or body.channels != {"post"}):
            raise ServiceError("UNKNOWN_BIRD_REQUIRED", "求鉴定适用于未知鸟种的社区讨论帖", 422)
        if "map" in body.channels and (not point or species.get("sensitive") or not species):
            raise ServiceError(
                "MAP_LOCATION_RESTRICTED", "map requires location and a non-sensitive confirmed species", 422
            )
        media = (body.media or sighting.get("media")) if body.share_photo else None
        camera = sighting.get("camera", {})
        gallery = []
        for image in body.gallery:
            photo = one(db, "SELECT camera FROM photos WHERE owner=? AND id=?", owner, image.media)
            gallery.append(
                {
                    "media": image.media,
                    "kind": image.kind,
                    "label": image.label,
                    "camera": json.loads(photo["camera"]) if body.share_camera else {},
                    "manualCamera": image.manual_camera.model_dump(exclude_defaults=True)
                    if body.share_camera or manual_only
                    else {},
                }
            )
        if gallery:
            media, camera = gallery[0]["media"], gallery[0]["camera"]
        elif media:
            stored = one(db, "SELECT camera FROM photos WHERE owner=? AND id=?", owner, media)
            if not body.sighting:
                camera = json.loads(stored["camera"])
        value = {
            "speciesId": species.get("id", ""),
            "sourceRecord": citation,
            "speciesName": species_name(species),
            "title": body.title or species_name(species),
            "body": body.body,
            "anonymous": body.anonymous,
            "publicName": "匿名鸟友" if body.anonymous else member_card(db, owner)["nickname"],
            "memberId": None if body.anonymous else owner,
            "date": sighting.get("date") if body.share_date else None,
            "camera": {key: val for key, val in camera.items() if val} if body.share_camera else {},
            "source": "羽迹社区",
            "media": media,
            "coordinateSystem": "GCJ-02",
        }
        displays = {
            channel: {
                **value,
                "displayLocation": display_point(point, body.location_precision != "selected")
                if channel == "map"
                else None,
                "placeName": (sighting.get("place") or "所选公开位置")
                if channel == "map" and body.location_precision == "selected"
                else "约十公里范围"
                if channel == "map"
                else "",
                **(
                    {"precisionLabel": "作者所选位置", "locationPrecision": "selected"}
                    if channel == "map" and body.location_precision == "selected"
                    else {}
                ),
            }
            for channel in body.channels
        }
        if body.clip or body.clips:
            from bird_business.post_clips import bind as bind_clip

            if body.clip:
                displays["post"]["clip"] = bind_clip(db, body.clip, owner)
            else:
                displays["post"]["clips"] = [bind_clip(db, clip, owner) for clip in body.clips]
        if body.book:
            from bird_business.book_discussions import bind

            displays["post"]["book"] = bind(db, body.book, owner)
        if body.identification_help:
            displays["post"]["identificationHelp"] = True
        if body.species_tags:
            tags = [taxon(db, species_id) for species_id in dict.fromkeys(body.species_tags)]
            displays["post"]["speciesTags"] = [{"id": tag["id"], "name": species_name(tag)} for tag in tags]
        if body.share_profile:
            # The exact approved byline stays on this post. Never project later profile edits.
            bio = member_card(db, owner)["bio"].strip()
            if not bio:
                raise ServiceError("PROFILE_EMPTY", "请先在个人资料填写简介，或关闭展示简介。", 422)
            displays["post"]["publicBio"] = bio
        if gallery:
            displays["post"]["gallery"] = gallery
        preview_id = uid("preview")
        limited(db, "previews", "owner", owner, 100)
        db.execute(
            "INSERT INTO previews VALUES(?,?,?,?,?,?)",
            (preview_id, owner, body.sighting, encode(displays), encode(sorted(body.channels)), now()),
        )
        if gallery:
            displays["post"]["gallery"] = [gallery_metadata(image) for image in gallery]
        if body.book:
            from bird_business.book_discussions import card

            displays["post"]["book"] = card(db, displays["post"]["book"], owner)
        return {
            "id": preview_id,
            "display": {key: {**val, "media": bool(val["media"])} for key, val in displays.items()},
            **(
                {"photoIds": [image["media"] for image in gallery]}
                if (body.clip or body.clips) and gallery
                else {}
            ),
        }


@router.get(ROOT + "/previews/{record}/submission")
def preview_submission(record: str, database: DB, owner: Member):
    with database.transaction() as db:
        item = one(db, "SELECT * FROM previews WHERE id=? AND owner=?", record, owner)
        existing = db.execute(
            "SELECT id,channel,status FROM publications WHERE preview=?", (record,)
        ).fetchall()
        if existing:
            return {"phase": "submitted", "items": [dict(row) for row in existing]}
        if datetime.now(UTC) - datetime.fromisoformat(item["created"]) > timedelta(minutes=30):
            return {"phase": "expired", "items": []}
        reference = json.loads(item["payload"]).get("post", {}).get("book")
        if reference:
            from bird_business.book_discussions import recheck

            try:
                recheck(db, reference, owner)
            except ServiceError:
                return {"phase": "unavailable", "items": []}
        selected = json.loads(item["payload"]).get("post", {})
        for clip in ([selected["clip"]] if selected.get("clip") else []) + selected.get("clips", []):
            from bird_business.post_clips import recheck as check_clip

            try:
                check_clip(db, clip, owner)
            except ServiceError:
                return {"phase": "unavailable", "items": []}
        return {"phase": "ready", "items": []}


@router.post(ROOT + "/publications", status_code=201)
def publish(body: Submit, request: Request, database: DB, owner: Member):
    with database.transaction() as db:
        item = one(db, "SELECT * FROM previews WHERE id=? AND owner=?", body.preview, owner)
        existing = db.execute(
            "SELECT id,channel,status FROM publications WHERE preview=?", (body.preview,)
        ).fetchall()
        if existing:
            return {"items": [dict(row) for row in existing]}
        if datetime.now(UTC) - datetime.fromisoformat(item["created"]) > timedelta(minutes=30):
            raise conflict()
        result = []
        for channel, display in json.loads(item["payload"]).items():
            for clip in ([display["clip"]] if display.get("clip") else []) + display.get("clips", []):
                from bird_business.post_clips import recheck as check_clip
                from bird_business.post_clips import require_enabled

                require_enabled(request.app.state.settings)
                check_clip(db, clip, owner)
            if display.get("book"):
                from bird_business.book_discussions import recheck

                recheck(db, display["book"], owner)
            record = uid(channel)
            tags = display.pop("speciesTags", [])
            point = display.get("displayLocation") or {}
            db.execute(
                "INSERT INTO publications VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    record,
                    owner,
                    body.preview,
                    channel,
                    item["sighting"],
                    "pending",
                    encode(display),
                    display["speciesId"],
                    point.get("latitude"),
                    point.get("longitude"),
                    display["date"] or "",
                    now(),
                ),
            )
            if display.get("identificationHelp"):
                db.execute("INSERT INTO bird_polls VALUES(?,NULL,?)", (record, now()))
            db.executemany(
                "INSERT INTO post_species_tags(post,species) VALUES(?,?)",
                [(record, tag["id"]) for tag in tags],
            )
            result.append({"id": record, "channel": channel, "status": "pending"})
        return {"items": result}


def public(row: sqlite3.Row) -> dict:
    info = json.loads(row["display"])
    info.pop("_reviewVersion", None)
    media = info.pop("media", None)
    if "clip" in info:
        from bird_business.post_clips import public_metadata

        info["clip"] = public_metadata(info["clip"], row["id"])
    if "clips" in info:
        from bird_business.media_studio_store import descriptor

        info["clips"] = [
            descriptor(value, "posts", row["id"], index) for index, value in enumerate(info["clips"])
        ]
    if "book" in info:
        from bird_business.book_discussions import unavailable

        info["book"] = unavailable(info["book"])
    if info.get("gallery"):
        info["gallery"] = [
            {**gallery_metadata(image), "image": f"{ROOT}/publications/{row['id']}/photos/{index}"}
            for index, image in enumerate(info["gallery"])
        ]
    return {
        **info,
        "id": row["id"],
        "channel": row["channel"],
        "status": row["status"],
        "visibility": "public",
        "observedAt": None,
        "updatedAt": row["created"],
        "image": ROOT + "/publications/" + row["id"] + "/photo" if media or info.get("sourcePhoto") else "",
    }


def visible(db, record):
    return one(db, "SELECT * FROM publications WHERE id=? AND status='approved'", record)


def stored_publication_photo(db, row, display, index):
    gallery = display.get("gallery") or [{"media": display.get("media")}]
    if not 0 <= index < len(gallery):
        raise missing()
    jpeg = one(db, "SELECT jpeg FROM photos WHERE id=? AND owner=?", gallery[index]["media"], row["owner"])[0]
    return Response(jpeg, media_type=photo_type(jpeg), headers={"Cache-Control": "no-store"})


@router.get(ROOT + "/publications/{record}/photos/{index}")
def gallery_photo(record: str, index: int, database: DB):
    with database.transaction() as db:
        row = visible(db, record)
        return stored_publication_photo(db, row, json.loads(row["display"]), index)


@router.get(ROOT + "/publications/{record}/photo")
def photo(record: str, database: DB):
    with database.transaction() as db:
        row = visible(db, record)
        display = json.loads(row["display"])
        external_photo = display.get("sourcePhoto") if row["owner"] == "gbif" else None
        if not external_photo:
            return stored_publication_photo(db, row, display, 0)
    try:
        return Response(
            observation_thumbnail(external_photo["download"]),
            media_type="image/jpeg",
            headers={"Cache-Control": "public,max-age=600"},
        )
    except (OSError, ValueError) as error:
        raise ServiceError("PHOTO_UNAVAILABLE", "原社区照片暂不可用", 503) from error


def discussion_summary(db, record, owner):
    reactions = [
        row[0] for row in db.execute("SELECT kind FROM reactions WHERE post=? AND owner=?", (record, owner))
    ]
    return {
        "reactions": reactions,
        "bookmarked": "bookmark" in reactions,
        "likes": db.execute(
            "SELECT count(*) FROM reactions WHERE post=? AND kind='like'", (record,)
        ).fetchone()[0],
        "replyCount": db.execute(
            "SELECT count(*) FROM replies WHERE post=? AND status='approved'", (record,)
        ).fetchone()[0],
    }


def discussion_reply(db, row, viewer=None):
    result = dict(row)
    card = member_card(db, result["memberId"])
    result.update(publicName=card["nickname"], avatar=card["avatar"], frame=card.get("frame", ""))
    attached = db.execute(
        "SELECT position FROM reply_media WHERE reply=? ORDER BY position", (result["id"],)
    ).fetchall()
    result["mediaCount"] = len(attached)
    from bird_business.media_studio_store import descriptor

    clips = db.execute(
        "SELECT * FROM reply_clips WHERE reply=? ORDER BY position", (result["id"],)
    ).fetchall()
    result["clipCount"] = len(clips)
    result["clips"] = (
        [descriptor(json.loads(v["metadata"]), "replies", result["id"], v["position"]) for v in clips]
        if result.get("status") == "approved"
        else []
    )
    result["gallery"] = (
        [
            {
                "image": ROOT
                + "/publications/"
                + result.get("postId", result.get("post", ""))
                + "/replies/"
                + result["id"]
                + "/photos/"
                + str(photo[0])
            }
            for photo in attached
        ]
        if result.get("status") == "approved"
        else []
    )
    parent = db.execute("SELECT owner,status FROM replies WHERE id=?", (result["parentId"],)).fetchone()
    result["replyToName"] = (
        member_card(db, parent["owner"])["nickname"] if parent and parent["status"] == "approved" else ""
    )
    result["likes"] = db.execute(
        "SELECT count(*) FROM reply_likes WHERE reply=?", (result["id"],)
    ).fetchone()[0]
    result["liked"] = bool(
        db.execute("SELECT 1 FROM reply_likes WHERE reply=? AND owner=?", (result["id"], viewer)).fetchone()
    )
    result["pinned"] = bool(db.execute("SELECT 1 FROM reply_pins WHERE reply=?", (result["id"],)).fetchone())
    return result


def pinned_discussion_reply(db, record, viewer):
    row = db.execute(
        "SELECT r.id,r.post postId,r.owner memberId,r.body,r.species,r.created,r.status,r.parent parentId "
        "FROM reply_pins p JOIN replies r ON r.id=p.reply AND r.post=p.post "
        "WHERE p.post=? AND r.status='approved'",
        (record,),
    ).fetchone()
    return discussion_reply(db, row, viewer) if row else None


def discussion_post(db, row, viewer):
    item = {**public(row), **discussion_summary(db, row["id"], viewer)}
    if row["channel"] == "post":
        # The approved nickname and optional bio remain snapshots. Only the preset art follows edits.
        if item.get("anonymous") is False and item.get("memberId") == row["owner"]:
            card = member_card(db, row["owner"])
            item.update(avatar=card["avatar"], frame=card.get("frame", ""))
        if viewer == row["owner"] and row["status"] in ("pending", "approved"):
            item["canEditPost"] = True
        item["speciesTags"] = [
            {"id": bird["id"], "name": species_name(dict(bird))}
            for bird in db.execute(
                "SELECT id,name,english,scientific FROM taxa WHERE id IN "
                "(SELECT species FROM discussion_species WHERE post=?) ORDER BY name,id",
                (row["id"],),
            )
        ]
    reference = json.loads(row["display"]).get("book")
    if reference:
        from bird_business.book_discussions import card

        item["book"] = card(db, reference, viewer)
    if item.get("identificationHelp"):
        item["poll"] = poll_summary(db, row, viewer)
    return item


@router.put(ROOT + "/publications/{record}/identification/{action}")
def identify(record: str, action: Literal["vote", "resolve"], body: BirdChoice, database: DB, owner: Member):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        post = visible(db, record)
        if action == "vote":
            vote(db, post, owner, body.species)
        else:
            resolve_poll(db, post, owner, body.species)
        return poll_summary(db, post, owner)


@router.delete(ROOT + "/publications/{record}/identification/vote")
def retract_identification(record: str, database: DB, owner: Member):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        post = visible(db, record)
        retract_vote(db, post, owner)
        return poll_summary(db, post, owner)


@router.get(ROOT + "/publications/{record}")
def detail(
    record: str,
    database: DB,
    owner: Annotated[str | None, Depends(public_reader)],
    replyOffset: Annotated[int, Query(ge=0)] = 0,
):
    with database.transaction() as db:
        row = visible(db, record)
        related = db.execute(
            "SELECT id,channel FROM publications WHERE preview=? AND id!=? AND status='approved'",
            (row["preview"], record),
        ).fetchone()
        reply_total = db.execute(
            "SELECT count(*) FROM replies WHERE post=? "
            "AND (status='approved' OR (owner=? AND status='pending'))",
            (record, owner),
        ).fetchone()[0]
        return {
            **discussion_post(db, row, owner),
            "features": {
                "threadedReplies": True,
                "replyLikes": True,
                "replyPinning": True,
                "replyMedia": True,
            },
            "canChangeByline": (
                row["owner"] == owner
                and row["channel"] == "post"
                and not json.loads(row["display"]).get("book")
                and not (
                    json.loads(row["display"]).get("anonymous")
                    and db.execute(
                        "SELECT 1 FROM publications WHERE channel='map' AND preview=?", (row["preview"],)
                    ).fetchone()
                )
            ),
            "canPinReplies": row["owner"] == owner,
            "pinnedReply": pinned_discussion_reply(db, record, owner),
            "related": dict(related) if related else None,
            "ownedSighting": row["sighting"] if row["owner"] == owner else None,
            "replyHasMore": replyOffset + 100 < reply_total,
            "replyOffset": replyOffset,
            "replies": [
                discussion_reply(db, reply, owner)
                for reply in db.execute(
                    "SELECT id,post postId,owner memberId,body,species,created,status,parent parentId "
                    "FROM replies WHERE post=? AND (status='approved' OR (owner=? AND status='pending')) "
                    "ORDER BY created DESC,id DESC LIMIT 100 OFFSET ?",
                    (record, owner, replyOffset),
                )
            ],
        }


@router.get(ROOT + "/posts")
def feed(
    request: Request,
    database: DB,
    owner: Annotated[str | None, Depends(public_reader)],
    species: str = "",
    limit: Limit = 40,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    with database.transaction() as db:
        where = " FROM publications WHERE status='approved' AND channel='post'"
        filters = ()
        if species:
            where += " AND id IN (SELECT post FROM discussion_species WHERE species=?)"
            filters = (species,)
        total = db.execute("SELECT count(*)" + where, filters).fetchone()[0]
        rows = db.execute(
            "SELECT *" + where + " ORDER BY created DESC,id LIMIT ? OFFSET ?",
            (*filters, limit, offset),
        )
        items = [discussion_post(db, row, owner) for row in rows]
        return {
            "items": items,
            "total": total,
            "hasMore": offset + len(items) < total,
            "features": {"threadedReplies": True, "replyMedia": True, **clip_features(request)},
        }


@router.get(ROOT + "/external")
def external(database: DB, limit: Limit = 60, offset: Annotated[int, Query(ge=0)] = 0):
    with database.transaction() as db:
        rows = db.execute(
            "SELECT * FROM publications WHERE owner='gbif' AND status='approved' "
            "ORDER BY day DESC,id LIMIT ? OFFSET ?",
            (limit + 1, offset),
        ).fetchall()
        return {"items": [public(row) for row in rows[:limit]], "hasMore": len(rows) > limit}


@router.get(ROOT + "/mine")
def mine(request: Request, database: DB, owner: Member):
    with database.transaction() as db:
        return {
            "features": clip_features(request),
            "items": [
                {**discussion_post(db, row, owner), "ownedSighting": row["sighting"], "reason": row["reason"]}
                for row in db.execute(
                    "SELECT p.*, coalesce(f.reason,'') reason FROM publications p "
                    "LEFT JOIN review_feedback f ON f.target=p.id WHERE p.owner=? "
                    "ORDER BY p.created DESC LIMIT 100",
                    (owner,),
                )
            ],
        }


def editable_post(db, record, owner):
    row = one(
        db,
        "SELECT * FROM publications WHERE id=? AND owner=? AND channel='post' "
        "AND status IN ('pending','approved')",
        record,
        owner,
    )
    display = json.loads(row["display"])
    # A linked map record has a shared attribution. Do not de-anonymize it indirectly.
    paired = db.execute(
        "SELECT 1 FROM publications WHERE preview=? AND channel='map'", (row["preview"],)
    ).fetchone()
    lock = "整本手帐须署名" if display.get("book") else "与地图鸟讯共用署名" if paired else ""
    version = identifier(
        owner, encode([record, row["status"], display, member_card(db, owner)["nickname"]]).encode()
    )
    return row, display, lock, version


@router.get(ROOT + "/publications/{record}/edit")
def edit_post(record: str, database: DB, owner: Member, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    with database.transaction() as db:
        row, display, lock, version = editable_post(db, record, owner)
        return {
            "id": record,
            "title": display.get("title", ""),
            "body": display.get("body", ""),
            "anonymous": display.get("anonymous", True),
            "attributionLock": lock,
            "canEmptyBody": bool(row["sighting"]),
            "publishedName": display.get("publicName", ""),
            "version": version,
            "status": row["status"],
            "nickname": member_card(db, owner)["nickname"],
        }


@router.put(ROOT + "/publications/{record}/edit")
def revise_post(record: str, body: PostRevision, database: DB, owner: Member):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        row, display, lock, version = editable_post(db, record, owner)
        if body.version != version:
            raise conflict()
        if not row["sighting"] and not body.body:
            raise ServiceError("EMPTY_POST", "请填写正文", 422)
        if body.anonymous != display.get("anonymous", True):
            if lock:
                raise conflict()
            if body.anonymous:
                display.update(anonymous=True, publicName="匿名鸟友", memberId=None)
                display.pop("publicBio", None)
            else:
                if not body.confirm_attribution:
                    raise ServiceError("CONFIRM_ATTRIBUTION", "请确认公开署名", 422)
                one(db, "SELECT 1 FROM profiles WHERE member=?", owner)
                display.update(anonymous=False, publicName=member_card(db, owner)["nickname"], memberId=owner)
        display.update(title=body.title, body=body.body)
        if display == json.loads(row["display"]):
            return {"id": record, "status": row["status"], "changed": False}
        display["_reviewVersion"] = uid("edit")
        # Hiding a byline alone retains the 0.4.148 privacy action. Any text
        # change or public attribution must pass moderation before appearing.
        previous = json.loads(row["display"])
        hide_only = (
            row["status"] == "approved"
            and body.anonymous
            and not previous.get("anonymous", True)
            and body.title == previous.get("title", "")
            and body.body == previous.get("body", "")
        )
        status = "approved" if hide_only else "pending"
        if hide_only:
            display.pop("_reviewVersion", None)
        db.execute(
            "UPDATE publications SET display=?,status=? WHERE id=? AND owner=?",
            (encode(display), status, record, owner),
        )
        return {"id": record, "status": status, "changed": True}


@router.put(ROOT + "/publications/{record}/byline")
def change_byline(record: str, body: PostByline, database: DB, owner: Member):
    with database.transaction() as db:
        db.execute("BEGIN IMMEDIATE")
        row = one(
            db,
            "SELECT display FROM publications WHERE id=? AND owner=? "
            "AND channel='post' AND status='approved'",
            record,
            owner,
        )
        display = json.loads(row["display"])
        anonymous = body.mode == "anonymous"
        if display.get("book") or display.get("anonymous") is None or display["anonymous"] == anonymous:
            raise conflict()
        # The legacy client may hide its byline, but cannot disclose the owner of a linked map.
        if (
            not anonymous
            and db.execute(
                "SELECT 1 FROM publications WHERE channel='map' AND preview="
                "(SELECT preview FROM publications WHERE id=?)",
                (record,),
            ).fetchone()
        ):
            raise conflict()
        display.pop("_reviewVersion", None)
        # Only the server may supply the new byline. Never copy the bio or modify a paired map record.
        if anonymous:
            display.update(anonymous=True, memberId=None, publicName="匿名鸟友")
            display.pop("publicBio", None)
            status = "approved"
        else:
            profile = one(db, "SELECT nickname FROM profiles WHERE member=?", owner)
            if not body.expected_name or profile["nickname"] != body.expected_name:
                raise conflict()
            display.update(anonymous=False, memberId=owner, publicName=profile["nickname"])
            status = "pending"
        db.execute(
            "UPDATE publications SET display=?, status=? WHERE id=? AND owner=?",
            (encode(display), status, record, owner),
        )
        return {"id": record, "anonymous": anonymous, "status": status}


@router.delete(ROOT + "/publications/{record}", status_code=204)
def withdraw(record: str, database: DB, owner: Member):
    with database.transaction() as db:
        one(db, "SELECT id FROM publications WHERE owner=? AND id=?", owner, record)
        db.execute("UPDATE publications SET status='withdrawn' WHERE id=?", (record,))
    return Response(status_code=204)


@router.get("/api/v1/map/observations")
def map_records(
    database: DB,
    owner: Annotated[str | None, Depends(public_reader)],
    minLatitude: float = Query(-90, ge=-90, le=90),
    maxLatitude: float = Query(90, ge=-90, le=90),
    minLongitude: float = Query(-180, ge=-180, le=180),
    maxLongitude: float = Query(180, ge=-180, le=180),
    scope: Literal["all", "public", "mine"] = "all",
    origin: Literal["all", "local", "external"] = "all",
    coordinateSystem: Literal["GCJ-02"] = "GCJ-02",
    speciesId: str = "",
    startDate: str = "",
    endDate: str = "",
    sort: Literal["collected", "recent"] = "collected",
    cursor: str = "",
    limit: Limit = 60,
    zoom: Annotated[int | None, Query(ge=3, le=20)] = None,
):
    if minLatitude > maxLatitude or (startDate and endDate and startDate > endDate):
        raise ServiceError("INVALID_BOUNDS", "invalid map filters", 422)
    # A guest can request only the published layer. No private rows may affect counts,
    # cluster centres, bounds, cursors or detail lists. Invalid credentials still fail.
    if owner is None and scope != "public":
        raise ServiceError("AUTH_REQUIRED", "sign in to include personal observations", 401)
    source = """WITH records AS (
        SELECT id,created,lat,lon,species,day,'public' visibility FROM publications
        WHERE status='approved' AND channel='map' AND :scope!='mine'
        AND (:owner IS NOT NULL OR species IN (SELECT id FROM taxa WHERE sensitive=0))
        AND (:origin='all' OR (:origin='external' AND owner='gbif') OR (:origin='local' AND owner!='gbif'))
        UNION ALL SELECT id,created,json_extract(payload,'$.mapPoint.latitude'),
        json_extract(payload,'$.mapPoint.longitude'),
        coalesce(json_extract(payload,'$.species'),''),coalesce(json_extract(payload,'$.date'),''),'private'
        FROM sightings
        WHERE :owner IS NOT NULL AND owner=:owner AND :scope!='public' AND :origin!='external')
        SELECT * FROM records WHERE lat BETWEEN :south AND :north AND
        ((:west<=:east AND lon BETWEEN :west AND :east) OR (:west>:east AND (lon>=:west OR lon<=:east)))
        AND (:species='' OR species=:species OR (:species='__unknown__' AND species=''))
        AND (:start='' OR day>=:start) AND (:end='' OR (day!='' AND day<=:end))"""
    args = dict(
        scope=scope,
        origin=origin,
        owner=owner,
        west=minLongitude,
        east=maxLongitude,
        north=maxLatitude,
        south=minLatitude,
        species=speciesId,
        start=startDate,
        end=endDate,
        limit=limit + 1,
    )
    with database.transaction() as db:
        if zoom is not None:
            span = (
                (maxLongitude - minLongitude) % 360
                if minLongitude > maxLongitude
                else maxLongitude - minLongitude
            )
            step = 360 / 2 ** (zoom + 2)
            while step * 32 < max(span, maxLatitude - minLatitude):
                step *= 2
            args["step"] = step
            groups = db.execute(
                """SELECT visibility, count(*) AS size, avg(lat) AS lat, avg(lon) AS lon,
                min(lat) AS south, max(lat) AS north, min(lon) AS west, max(lon) AS east
                FROM ("""
                + source
                + """) GROUP BY visibility, cast((lat+90)/:step AS integer),
                cast((lon+180)/:step AS integer)""",
                args,
            )
            clusters = [
                dict(
                    count=row["size"],
                    visibility=row["visibility"],
                    latitude=row["lat"],
                    longitude=row["lon"],
                    minLatitude=row["south"],
                    maxLatitude=row["north"],
                    minLongitude=row["west"],
                    maxLongitude=row["east"],
                )
                for row in groups
            ]
            return {"total": sum(group["count"] for group in clusters), "clusters": clusters}
        total = db.execute("SELECT count(*) FROM (" + source + ")", args).fetchone()[0]
        if cursor:
            pieces = cursor.split("|")
            valid = len(cursor) <= 256 and (
                len(pieces) == 2
                if sort == "collected"
                else len(pieces) == 5 and pieces[:2] == ["v2", "recent"]
            )
            if not valid:
                raise ServiceError("INVALID_CURSOR", "invalid map cursor", 422)
            if sort == "recent":
                args.update(day=pieces[2], stamp=pieces[3], key=pieces[4])
                source += " AND (day,created,id)<(:day,:stamp,:key)"
            else:
                args.update(stamp=pieces[0], key=pieces[1])
                source += " AND (created,id)<(:stamp,:key)"
        order = "day DESC,created DESC,id DESC" if sort == "recent" else "created DESC,id DESC"
        rows = db.execute(source + " ORDER BY " + order + " LIMIT :limit", args).fetchall()
        items = []
        for row in rows[:limit]:
            if row["visibility"] == "public":
                items.append(public(visible(db, row["id"])))
            else:
                data = json.loads(
                    one(db, "SELECT payload FROM sightings WHERE id=? AND owner=?", row["id"], owner)[0]
                )
                items.append(
                    {
                        "id": row["id"],
                        "visibility": "private",
                        "speciesId": row["species"],
                        "speciesName": species_name(taxon(db, row["species"])),
                        "day": row["day"],
                        "date": row["day"],
                        "placeName": data["place"],
                        "displayLocation": data["mapPoint"],
                        "source": "我的观察",
                        "coordinateSystem": coordinateSystem,
                    }
                )
        next_cursor = rows[limit - 1]["created"] + "|" + rows[limit - 1]["id"] if len(rows) > limit else ""
        if next_cursor and sort == "recent":
            next_cursor = "v2|recent|" + rows[limit - 1]["day"] + "|" + next_cursor
        return {"items": items, "nextCursor": next_cursor, "total": total, "sort": sort}


@router.get("/api/v1/map/observations/{record}")
def map_detail(record: str, database: DB, owner: Member):
    with database.transaction() as db:
        if record.startswith("obs_"):
            row = one(db, "SELECT payload FROM sightings WHERE id=? AND owner=?", record, owner)
            data = json.loads(row["payload"])
            return {
                "id": record,
                "channels": channel_status(db, record, owner),
                **data,
                "visibility": "private",
                "displayLocation": data["mapPoint"],
                "coordinateSystem": "GCJ-02",
                "speciesId": data["species"],
                "speciesName": species_name(taxon(db, data["species"])),
            }
        row = visible(db, record)
        if row["channel"] != "map":
            raise missing()
        return public(row)


@router.post(ROOT + "/publications/{record}/replies", status_code=201)
def reply(record: str, body: Reply, request: Request, database: DB, owner: Member):
    if body.media_owner is not None:
        from bird_business.media_studio_store import expected_owner
        from bird_business.post_clips import require_enabled

        expected_owner(body.media_owner, owner)
        require_enabled(request.app.state.settings)
    with database.transaction() as db:
        if body.identification_vote:
            db.execute("BEGIN IMMEDIATE")
        post = visible(db, record)
        taxon(db, body.species)
        existing = db.execute(
            "SELECT * FROM replies WHERE owner=? AND ref=?", (owner, body.reference)
        ).fetchone()
        if existing:
            previous_media = [
                row[0]
                for row in db.execute(
                    "SELECT media FROM reply_media WHERE reply=? ORDER BY position", (existing["id"],)
                )
            ]
            previous_clips = [
                r[0]
                for r in db.execute(
                    "SELECT clip FROM reply_clips WHERE reply=? ORDER BY position", (existing["id"],)
                )
            ]
            if previous_media != body.media or previous_clips != body.clips:
                raise conflict()
            if (existing["post"], existing["body"], existing["species"], existing["parent"]) != (
                record,
                body.body,
                body.species,
                body.parentId,
            ):
                raise conflict()
            return {
                "id": existing["id"],
                "status": existing["status"],
                "parentId": existing["parent"],
                "mediaCount": len(previous_media),
                "clipCount": len(previous_clips),
            }
        if body.parentId:
            # A reply cannot attach to another post or disclose an unapproved parent.
            one(
                db,
                "SELECT id FROM replies WHERE id=? AND post=? AND status='approved'",
                body.parentId,
                record,
            )
        for media in body.media:
            one(db, "SELECT id FROM photos WHERE owner=? AND id=?", owner, media)
        from bird_business.post_clips import bind as bind_clip

        selected_clips = [bind_clip(db, value, owner) for value in body.clips]
        limited(db, "replies", "owner", owner, 40)
        if body.identification_vote:
            vote(db, post, owner, body.species)
        key = uid("reply")
        db.execute(
            "INSERT INTO replies(id,post,owner,body,species,status,created,ref,parent) "
            "VALUES(?,?,?,?,?,?,?,?,?)",
            (key, record, owner, body.body, body.species, "pending", now(), body.reference, body.parentId),
        )
        for position, media in enumerate(body.media):
            db.execute("INSERT INTO reply_media VALUES(?,?,?)", (key, position, media))
        for position, clip in enumerate(selected_clips):
            db.execute("INSERT INTO reply_clips VALUES(?,?,?,?)", (key, position, clip["id"], encode(clip)))
        return {
            "id": key,
            "status": "pending",
            "parentId": body.parentId,
            "mediaCount": len(body.media),
            "clipCount": len(selected_clips),
        }


@router.put(ROOT + "/publications/{record}/replies/{reply_id}/like")
@router.delete(ROOT + "/publications/{record}/replies/{reply_id}/like")
def like_reply(record: str, reply_id: str, request: Request, database: DB, owner: Member):
    with database.transaction() as db:
        visible(db, record)
        one(db, "SELECT id FROM replies WHERE id=? AND post=? AND status='approved'", reply_id, record)
        if request.method == "PUT":
            db.execute("INSERT OR IGNORE INTO reply_likes VALUES(?,?)", (owner, reply_id))
        else:
            db.execute("DELETE FROM reply_likes WHERE owner=? AND reply=?", (owner, reply_id))
        return {
            "id": reply_id,
            "liked": request.method == "PUT",
            "likes": db.execute("SELECT count(*) FROM reply_likes WHERE reply=?", (reply_id,)).fetchone()[0],
        }


@router.put(ROOT + "/publications/{record}/replies/{reply_id}/pin")
@router.delete(ROOT + "/publications/{record}/replies/{reply_id}/pin")
def pin_reply(record: str, reply_id: str, request: Request, database: DB, owner: Member):
    with database.transaction() as db:
        post = visible(db, record)
        if post["owner"] != owner:
            raise ServiceError("FORBIDDEN", "只有发布者可以置顶回复", 403)
        one(db, "SELECT id FROM replies WHERE id=? AND post=? AND status='approved'", reply_id, record)
        if request.method == "PUT":
            db.execute(
                "INSERT INTO reply_pins VALUES(?,?,?,?) ON CONFLICT(post) DO UPDATE SET "
                "reply=excluded.reply,owner=excluded.owner,created=excluded.created",
                (record, reply_id, owner, now()),
            )
        else:
            # A late unpin of an old comment cannot clear a newly selected pin.
            db.execute("DELETE FROM reply_pins WHERE post=? AND reply=?", (record, reply_id))
        return {"pinnedReply": pinned_discussion_reply(db, record, owner)}


@router.post("/api/v2/observations/{record}/adopt")
def adopt(record: str, body: Adopt, database: DB, owner: Member):
    with database.transaction() as db:
        sighting = one(db, "SELECT payload FROM sightings WHERE owner=? AND id=?", owner, record)
        suggestion = one(
            db,
            "SELECT r.species FROM replies r JOIN publications p ON p.id=r.post WHERE "
            "r.id=? AND r.status='approved' AND p.status='approved' AND p.sighting=? AND p.owner=? "
            "AND r.species IS NOT NULL",
            body.reply,
            record,
            owner,
        )
        data = json.loads(sighting["payload"])
        if not db.execute("SELECT 1 FROM identifications WHERE reply=?", (body.reply,)).fetchone():
            data["species"] = suggestion["species"]
            db.execute("UPDATE sightings SET payload=? WHERE id=?", (encode(data), record))
            invalidate_previews(db, record)
            db.execute(
                "INSERT INTO identifications VALUES(?,?,?,?,?)",
                (uid("ident"), record, body.reply, suggestion["species"], now()),
            )
        return data


@router.put(ROOT + "/publications/{record}/{kind}")
@router.delete(ROOT + "/publications/{record}/reactions/{kind}")
def react(record: str, kind: Literal["like", "bookmark"], request: Request, database: DB, owner: Member):
    with database.transaction() as db:
        visible(db, record)
        if request.method == "PUT":
            db.execute("INSERT OR IGNORE INTO reactions VALUES(?,?,?)", (owner, record, kind))
        else:
            db.execute("DELETE FROM reactions WHERE owner=? AND post=? AND kind=?", (owner, record, kind))
        return {"active": request.method == "PUT", **discussion_summary(db, record, owner)}


@router.get(ROOT + "/bookmarks")
def bookmarks(
    request: Request,
    database: DB,
    owner: Member,
    limit: int = Query(default=100, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
):
    with database.transaction() as db:
        total = db.execute(
            "SELECT COUNT(*) FROM publications p JOIN reactions r ON p.id=r.post "
            "WHERE r.owner=? AND r.kind='bookmark' AND p.status='approved'",
            (owner,),
        ).fetchone()[0]
        rows = db.execute(
            "SELECT p.* FROM publications p JOIN reactions r "
            "ON p.id=r.post WHERE r.owner=? AND r.kind='bookmark' AND p.status='approved' "
            "ORDER BY p.created DESC, p.id DESC LIMIT ? OFFSET ?",
            (owner, limit, offset),
        ).fetchall()
        return {
            "features": clip_features(request),
            "items": [discussion_post(db, row, owner) for row in rows],
            "pagination": 1,
            "total": total,
            "hasMore": offset + len(rows) < total,
            "nextOffset": offset + len(rows),
        }


@router.get(ROOT + "/me")
def growth(database: DB, owner: Member):
    with database.transaction() as db:
        return progress(db, owner)


@router.get(ROOT + "/android/unread")
def unread_stamp(database: DB, owner: Member, response: Response):
    """Only a cursor, never a sender, room name, message, location or media."""
    response.headers.update({"Cache-Control": "private,no-store", "Vary": "Authorization"})
    with database.transaction() as db:
        row = db.execute(
            """
            WITH candidates AS (
              SELECT m.id,m.created,m.sender FROM messages m
              LEFT JOIN chat_reads r ON r.owner=:owner AND r.peer=m.sender
              WHERE m.recipient=:owner AND m.created>COALESCE(r.stamp,'')
                AND NOT EXISTS (SELECT 1 FROM chat_mutes
                    WHERE owner=:owner AND kind='chat' AND target=m.sender)
              UNION ALL
              SELECT m.id,m.created,m.sender FROM group_members g
              JOIN group_messages m ON m.room=g.room
              WHERE g.member=:owner AND g.state='joined' AND m.created>=g.joined AND m.created>g.seen
                AND NOT EXISTS (SELECT 1 FROM group_events WHERE message=m.id)
                AND NOT EXISTS (SELECT 1 FROM chat_mutes
                    WHERE owner=:owner AND kind='group' AND target=m.room)
            )
            SELECT COALESCE(MAX(c.created),'') FROM candidates c
            WHERE c.sender!=:owner
              AND NOT EXISTS (SELECT 1 FROM blocks WHERE
                    (owner=:owner AND member=c.sender) OR (member=:owner AND owner=c.sender))
              AND NOT EXISTS (SELECT 1 FROM decisions WHERE target=c.id AND status='report_removed')
              AND NOT EXISTS (SELECT 1 FROM message_attachments WHERE message=c.id AND state!='active')
            """,
            {"owner": owner},
        ).fetchone()
        return {"latest": row[0]}


@router.get(ROOT + "/inbox")
def inbox(database: DB, owner: Member):
    with database.transaction() as db:
        return {
            "items": [
                {
                    **history_line(db, row, owner),
                    "profile": member_card(db, row["peer"]),
                    "relationship": relationship(db, owner, row["peer"]),
                    "muted": muted(db, owner, "chat", row["peer"]),
                    "unread": db.execute(
                        "SELECT count(*) FROM messages WHERE sender=? AND recipient=? AND created>COALESCE("
                        "(SELECT stamp FROM chat_reads WHERE owner=? AND peer=?),'')",
                        (row["peer"], owner, owner, row["peer"]),
                    ).fetchone()[0],
                }
                for row in db.execute(
                    "SELECT * FROM (SELECT id,body,created,sender, "
                    "CASE WHEN sender=? THEN recipient ELSE sender END peer, row_number() OVER "
                    "(PARTITION BY CASE WHEN sender=? THEN recipient ELSE sender END "
                    "ORDER BY created DESC) pos "
                    "FROM messages WHERE sender=? OR recipient=?) WHERE pos=1 "
                    "AND NOT EXISTS (SELECT 1 FROM blocks WHERE (owner=? AND member=peer) "
                    "OR (member=? AND owner=peer)) "
                    "ORDER BY created DESC LIMIT 100",
                    (owner, owner, owner, owner, owner, owner),
                )
            ]
        }


@router.get(ROOT + "/messages/{peer}")
def messages(peer: str, database: DB, owner: Member, before: str = "", before_id: str = ""):
    with database.transaction() as db:
        if blocked(db, owner, peer):
            raise missing()
        rows = db.execute(
            "SELECT id,sender,body,created FROM messages WHERE ((sender=? AND recipient=?) OR "
            "(sender=? AND recipient=?)) AND (?='' OR created<? OR (created=? AND id<?)) "
            "ORDER BY created DESC, id DESC LIMIT 61",
            (peer, owner, owner, peer, before, before, before, before_id),
        ).fetchall()
        return {
            "items": [history_line(db, row, owner) for row in reversed(rows[:60])],
            "hasMore": len(rows) > 60,
            "features": CHAT_FEATURES,
        }


@router.get(ROOT + "/chat-media/{message}")
def chat_photo(message: str, database: DB, owner: Member):
    with database.transaction() as db:
        data = shared_photo(db, message, owner)
        return Response(
            data,
            media_type=photo_type(data),
            headers={"Cache-Control": "private, no-store"},
        )


@router.get(ROOT + "/chat-media/{message}/thumbnail")
def chat_thumbnail(message: str, database: DB, owner: Member):
    with database.transaction() as db:
        data = shared_photo(db, message, owner)
        try:
            with Image.open(BytesIO(data)) as original:
                image = ImageOps.fit(ImageOps.exif_transpose(original).convert("RGB"), (256, 256))
                output = BytesIO()
                image.save(output, "JPEG", quality=86, optimize=True)
        except (UnidentifiedImageError, OSError, ValueError) as error:
            raise missing() from error
        return Response(
            output.getvalue(), media_type="image/jpeg", headers={"Cache-Control": "private, no-store"}
        )


@router.put(ROOT + "/chat-messages/{message}/reaction")
def react_message(message: str, body: MessageReaction, database: DB, owner: Member):
    with database.transaction() as db:
        return set_reaction(db, message, owner, body.emoji)


@router.delete(ROOT + "/chat-messages/{message}/reaction")
def unreact_message(message: str, database: DB, owner: Member):
    with database.transaction() as db:
        return set_reaction(db, message, owner, None)


@router.post(ROOT + "/messages/{peer}", status_code=201)
def send(peer: str, body: Message, database: DB, owner: Member, request: Request):
    if body.card and body.card.kind == "book" and getattr(request.state, "android_books", True) is False:
        raise ServiceError("BOOK_CONSENT", "pair again with journal access", 403)
    with database.transaction() as db:
        one(db, "SELECT id FROM members WHERE id=?", peer)
        if (
            peer == owner
            or db.execute(
                "SELECT 1 FROM blocks WHERE (owner=? AND member=?) OR (owner=? AND member=?)",
                (peer, owner, owner, peer),
            ).fetchone()
        ):
            raise ServiceError("MESSAGE_UNAVAILABLE", "message unavailable", 403)
        previous = db.execute(
            "SELECT * FROM messages WHERE sender=? AND ref=?", (owner, body.reference)
        ).fetchone()
        if previous:
            if (
                previous["recipient"] != peer
                or previous["body"] != body.body
                or not same_card(db, previous["id"], body.card)
                or not same_reply(db, previous["id"], body.replyTo)
            ):
                raise conflict()
            return {"id": previous["id"]}
        settings = db.execute("SELECT dm FROM profiles WHERE member=?", (peer,)).fetchone()
        if settings and settings[0] == "friends" and relationship(db, owner, peer) != "friends":
            raise ServiceError("FRIENDS_ONLY", "recipient accepts messages from friends", 403)
        limited(db, "messages", "sender", owner, 60)
        key = uid("msg")
        stamp = now()
        db.execute(
            "INSERT INTO messages VALUES(?,?,?,?,?,?)", (key, owner, peer, body.body, stamp, body.reference)
        )
        save_card(db, key, owner, body.card)
        save_reply(db, key, body.replyTo, owner, "chat", peer)
        enqueue_reminders(db, key, "chat", owner, peer)
    hub = getattr(request.app.state, "realtime", None)
    if hub is not None:
        hub.publish(
            [peer, owner],
            {
                "type": "chat.message",
                "kind": "dm",
                "messageId": key,
                "sender": owner,
                "peer": peer,
                "created": stamp,
            },
        )
    return {"id": key}


@router.put(ROOT + "/blocks/{peer}")
@router.delete(ROOT + "/blocks/{peer}")
def block(peer: str, request: Request, database: DB, owner: Member):
    with database.transaction() as db:
        one(db, "SELECT id FROM members WHERE id=?", peer)
        if request.method == "PUT":
            if owner == peer:
                raise conflict()
            db.execute("INSERT OR IGNORE INTO blocks VALUES(?,?)", (owner, peer))
            db.execute("DELETE FROM friendships WHERE first=? AND second=?", sorted((owner, peer)))
            db.execute(
                "DELETE FROM group_members WHERE state='invited' AND "
                "((member=? AND invited_by=?) OR (member=? AND invited_by=?))",
                (owner, peer, peer, owner),
            )
        else:
            db.execute("DELETE FROM blocks WHERE owner=? AND member=?", (owner, peer))
        return {"blocked": request.method == "PUT"}


@router.post(ROOT + "/reports/{record}")
def report(record: str, body: Report, database: DB, owner: Member):
    with database.transaction() as db:
        if record.startswith("msg_"):
            one(db, "SELECT id FROM messages WHERE id=? AND recipient=?", record, owner)
        elif record.startswith("gmsg_"):
            one(
                db,
                "SELECT m.id FROM group_messages m JOIN group_members g ON g.room=m.room "
                "WHERE m.id=? AND g.member=? AND g.state='joined' AND m.created>=g.joined AND m.sender!=?",
                record,
                owner,
                owner,
            )
        else:
            visible(db, record)
        db.execute("INSERT OR IGNORE INTO reports VALUES(?,?,?,?)", (owner, record, body.reason, now()))
        return {"received": True}


def reviewer(principal: Annotated[Principal, Depends(require_principal)]):
    if not principal.subject.startswith("api-key:"):
        raise ServiceError("FORBIDDEN", "staff credential required", 403)
    return principal.subject


def review_version(display):
    token = display.get("_reviewVersion")
    return {"reviewVersion": token} if token else {}


@router.get(ROOT + "/moderation")
def queue(database: DB, staff: Annotated[str, Depends(reviewer)]):
    with database.transaction() as db:
        photos = [
            {**public(row), **review_version(json.loads(row["display"]))}
            for row in db.execute(
                "SELECT * FROM publications WHERE status='pending' ORDER BY created LIMIT 100"
            )
        ]
        replies = [
            dict(row)
            for row in db.execute(
                "SELECT id,post,body,species FROM replies WHERE status='pending' ORDER BY created LIMIT 100"
            )
        ]
        return {
            "publications": photos,
            "replies": replies,
            "reports": [
                dict(row)
                for row in db.execute(
                    "SELECT r.target,r.reason,r.created,coalesce(m.body,g.body) reportedMessage "
                    "FROM reports r LEFT JOIN messages m ON m.id=r.target "
                    "LEFT JOIN group_messages g ON g.id=r.target ORDER BY r.created DESC LIMIT 100"
                )
            ],
        }


@router.get(ROOT + "/moderation/{record}/photo")
def review_photo(record: str, database: DB, staff: Annotated[str, Depends(reviewer)], index: int = 0):
    with database.transaction() as db:
        return moderation_photo(db, record, index)


def moderation_photo(db, record, index=0):
    row = one(db, "SELECT owner,display FROM publications WHERE id=?", record)
    return stored_publication_photo(db, row, json.loads(row["display"]), index)


@router.post(ROOT + "/moderation/{record}")
def moderate(record: str, body: Decision, database: DB, staff: Annotated[str, Depends(reviewer)]):
    with database.transaction() as db:
        if record.startswith(("msg_", "gmsg_")):
            return decide_report(db, record, body.status, staff)
        return decide_publication(db, record, body.status, staff, version=body.reviewVersion)


def log_decision(db, record, status, staff):
    db.execute("INSERT INTO decisions VALUES(?,?,?,?,?)", (uid("review"), record, staff, status, now()))


def decide_publication(db, record, status, staff, *, pending_only=False, version=None):
    table = "replies" if record.startswith("reply_") else "publications"
    row = one(db, f"SELECT status FROM {table} WHERE id=?", record)
    if row["status"] == "withdrawn" or (
        (pending_only or status == "approved") and row["status"] != "pending"
    ):
        raise conflict()
    if table == "publications" and row["status"] == "pending":
        current = json.loads(one(db, "SELECT display FROM publications WHERE id=?", record)[0])
        if current.get("_reviewVersion") != version:
            raise conflict()
    if table == "publications" and status == "approved":
        source = one(db, "SELECT owner,display FROM publications WHERE id=?", record)
        display = json.loads(source["display"])
        for clip in ([display["clip"]] if display.get("clip") else []) + display.get("clips", []):
            from bird_business.post_clips import recheck as check_clip

            check_clip(db, clip, source["owner"])
        reference = json.loads(source["display"]).get("book")
        if reference:
            from bird_business.book_discussions import recheck

            recheck(db, reference, source["owner"])
    if table == "replies" and status == "approved":
        from bird_business.post_clips import recheck as check_clip

        author = one(db, "SELECT owner FROM replies WHERE id=?", record)[0]
        for clip in db.execute("SELECT metadata FROM reply_clips WHERE reply=?", (record,)):
            check_clip(db, json.loads(clip[0]), author)
    db.execute(f"UPDATE {table} SET status=? WHERE id=?", (status, record))
    log_decision(db, record, status, staff)
    return {"id": record, "status": status}


def decide_report(db, record, status, staff):
    one(db, "SELECT 1 FROM reports WHERE target=?", record)
    if status == "rejected":
        if record.startswith(("msg_", "gmsg_")):
            chats = "messages" if record.startswith("msg_") else "group_messages"
            db.execute(f"UPDATE {chats} SET body=? WHERE id=?", ("[该消息已被管理员移除]", record))
            db.execute("DELETE FROM message_attachments WHERE message=?", (record,))
            db.execute("DELETE FROM chat_cards WHERE message=?", (record,))
            db.execute("DELETE FROM chat_replies WHERE message=?", (record,))
            db.execute("DELETE FROM chat_reactions WHERE message=?", (record,))
            from bird_business.chat_push import cancel_message

            cancel_message(db, record)
        else:
            db.execute(
                "UPDATE publications SET status='rejected' WHERE id=? AND status='approved'", (record,)
            )
    db.execute("DELETE FROM reports WHERE target=?", (record,))
    log_decision(db, record, "report_removed" if status == "rejected" else "report_kept", staff)
    return {"id": record, "status": status}


@router.get(ROOT + "/publications/{record}/replies/{reply_id}/photos/{position}")
def reply_photo(record: str, reply_id: str, position: int, database: DB):
    with database.transaction() as db:
        visible(db, record)
        row = one(
            db,
            "SELECT p.jpeg FROM reply_media rm JOIN replies r ON r.id=rm.reply "
            "JOIN photos p ON p.id=rm.media AND p.owner=r.owner "
            "WHERE r.id=? AND r.post=? AND r.status='approved' AND rm.position=?",
            reply_id,
            record,
            position,
        )
        return Response(row[0], media_type=photo_type(row[0]), headers={"Cache-Control": "no-store"})
