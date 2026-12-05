"""Bounded catalogue and public-history context; never a local presence prediction."""

import ipaddress
import math
from datetime import timedelta
from urllib.parse import urlsplit

from bird_business.community import species_name, taxon
from bird_business.community_geo import distance_km
from bird_business.field_guide import guide
from bird_business.trip_parks import PARK_CONTEXT, park_points
from bird_common.errors import ServiceError

ROW_LIMIT = 5000


def source_kind(url):
    host = urlsplit(url).hostname or ""
    if host.endswith((".gov.cn", ".gov", ".gov.hk")):
        return "government", "政府机构网页"
    if any(
        host == domain or host.endswith("." + domain)
        for domain in ("gbif.org", "ebird.org", "inaturalist.org")
    ):
        return "nature-records", "自然记录平台"
    return "public-web", "公开网页"


def public_url(value):
    if not isinstance(value, str) or len(value) > 2000 or any(ord(c) < 33 for c in value):
        return False
    try:
        p = urlsplit(value)
        host, port = p.hostname or "", p.port
        if (
            p.scheme not in ("https", "http")
            or not host
            or p.username
            or p.password
            or port not in (None, 80, 443)
        ):
            return False
        if host == "localhost" or host.endswith((".localhost", ".local")):
            return False
        try:
            return ipaddress.ip_address(host).is_global
        except ValueError:
            return "." in host and not host.endswith(".")
    except ValueError:
        return False


def history(db, species, origin, radius, today):
    lat, lon = origin["latitude"], origin["longitude"]
    delta = min(180, radius / max(0.01, 111 * math.cos(math.radians(lat))))
    low, high = lon - delta, lon + delta
    longitude = "1=1" if delta == 180 else "p.lon BETWEEN :low AND :high"
    if low < -180:
        longitude = "(p.lon>=:wrapped OR p.lon<=:high)"
    elif high > 180:
        longitude = "(p.lon>=:low OR p.lon<=:wrapped)"
    params = {
        "species": species,
        "low": low,
        "high": high,
        "wrapped": low + 360 if low < -180 else high - 360,
        "south": max(-90, lat - radius / 110),
        "north": min(90, lat + radius / 110),
        "since": (today - timedelta(days=365)).isoformat(),
        "today": today.isoformat(),
        "limit": ROW_LIMIT + 1,
    }
    rows = db.execute(
        "SELECT p.lat,p.lon,p.day FROM publications p WHERE p.channel='map' AND p.status='approved' "
        "AND p.species=:species AND p.lat BETWEEN :south AND :north AND "
        + longitude
        + " AND p.day BETWEEN :since AND :today ORDER BY p.day DESC,p.id LIMIT :limit",
        params,
    ).fetchall()
    counts, areas, latest, records = [0] * 12, set(), "", 0
    for row in rows[:ROW_LIMIT]:
        if distance_km(lat, lon, row["lat"], row["lon"]) > radius:
            continue
        try:
            month = int(row["day"][5:7])
        except (ValueError, TypeError):
            continue
        if not 1 <= month <= 12:
            continue
        counts[month - 1] += 1
        records += 1
        areas.add((row["lat"], row["lon"]))
        latest = max(latest, row["day"])
    return {
        "records": records,
        "areas": len(areas),
        "months": counts,
        "latest": latest or None,
        "since": params["since"],
        "through": params["today"],
        "limited": len(rows) > ROW_LIMIT,
        "meaning": "loaded-public-history-not-presence",
    }


def catalogue_context(database, species_ids, origin, radius, today, *, include_places=True):
    species = []
    with database.transaction() as db:
        for code in species_ids:
            row = taxon(db, code)
            profile = guide(database.catalog_dir, code)
            fields = {field["key"]: field["value"] for field in profile["fields"]}
            protected = bool(row["sensitive"])
            species.append(
                {
                    "id": code,
                    "name": species_name(row),
                    "scientific": row["scientific"],
                    "protected": protected,
                    "habitat": fields.get("habitat"),
                    "diet": fields.get("diet"),
                    "lifestyle": fields.get("lifestyle"),
                    "inferred": profile["inferred"],
                    "source": {"title": profile["source"], "url": profile["sourceUrl"], "kind": "catalogue"},
                    "history": None if protected else history(db, code, origin, radius, today),
                }
            )
    places = []
    if include_places and not any(bird["protected"] for bird in species):
        for place in park_points():
            km = distance_km(
                origin["latitude"],
                origin["longitude"],
                place["point"]["latitude"],
                place["point"]["longitude"],
            )
            if km > radius:
                continue
            detail = PARK_CONTEXT.get(place["source"], {})
            places.append(
                {
                    "name": place["name"],
                    "point": place["point"],
                    "km": round(km, 1),
                    "source": place["source"],
                    "landscape": detail.get("landscape", []),
                    "seasonalReference": detail.get("seasonalReference"),
                    "sources": detail.get("sources", []),
                    "meaning": "public-place-not-bird-presence",
                }
            )
    return {
        "species": species,
        "places": sorted(places, key=lambda place: place["km"])[:8],
        "limits": [
            "生境为物种层面的概括，不证明所选区域有该鸟。",
            "各月为过去一年已加载公开记录；空白、数量和采样偏差不能解释为出现概率。",
            "公园资料和季节导赏为历史参考，需核实当天鸟况与通行情况。",
        ],
    }


def ensure_targets(birds):
    if any(bird["protected"] for bird in birds):
        raise ServiceError("FINDER_PROTECTED", "所选鸟种仅提供一般生境资料，不检索或标出具体地点。", 422)
