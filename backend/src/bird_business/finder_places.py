"""Resolve an explicitly selected source place through the configured map provider."""

from __future__ import annotations

import hashlib
import json
import math
from collections import OrderedDict, deque
from datetime import UTC, datetime
from threading import BoundedSemaphore, RLock
from time import monotonic
from typing import Annotated, Literal
from urllib.parse import urlencode
from urllib.request import Request as HttpRequest
from urllib.request import build_opener

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from bird_business.community import DB, Member
from bird_business.community_geo import distance_km
from bird_business.finder_evidence import catalogue_context, ensure_targets
from bird_business.trip_advice import BEIJING
from bird_business.trip_harness import NoRedirect
from bird_common.errors import ServiceError

router = APIRouter(prefix="/api/v1/map", tags=["bird-finder"])
PATH = "/ws/geocoder/v1/"
SUGGEST_PATH = "/ws/place/v1/suggestion/"


class FinderPlaceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)
    version: Literal[1]
    name: str = Field(min_length=2, max_length=240)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    radius: Literal[10, 30, 50, 80]
    speciesIds: list[Annotated[str, Field(min_length=1, max_length=100)]] = Field(min_length=1, max_length=5)


def _sign_query(path, params, secret):
    sorted_items = sorted(params.items())
    query = urlencode(sorted_items)
    if secret:
        raw = "&".join(f"{k}={v}" for k, v in sorted_items)
        sig = hashlib.md5((path + "?" + raw + secret).encode(), usedforsecurity=False).hexdigest()
        query += "&sig=" + sig
    return query


def provider_suggest(settings, name, *, limit=5):
    """Official Tencent Place Suggestion API for landmark/park names without city prefix."""
    key = settings.tencent_map_key.get_secret_value()
    if not key:
        return {"available": False, "code": "FINDER_PLACE_NOT_CONFIGURED", "items": []}
    params = {"keyword": name, "page_size": str(max(1, min(limit, 10))), "key": key}
    query = _sign_query(SUGGEST_PATH, params, settings.tencent_map_secret.get_secret_value())
    try:
        with build_opener(NoRedirect()).open(
            HttpRequest("https://apis.map.qq.com" + SUGGEST_PATH + "?" + query), timeout=4
        ) as response:
            raw = response.read(65537)
        if len(raw) > 65536:
            raise ValueError("size")
        envelope = json.loads(raw)
        if not isinstance(envelope, dict) or envelope.get("status") != 0:
            return {"available": False, "code": "FINDER_PLACE_AMBIGUOUS", "items": []}
        rows = envelope.get("data")
        if not isinstance(rows, list):
            return {"available": False, "code": "FINDER_PLACE_AMBIGUOUS", "items": []}
        items = []
        for entry in rows:
            if not isinstance(entry, dict):
                continue
            loc = entry.get("location")
            if not isinstance(loc, dict):
                continue
            lat, lon = loc.get("lat"), loc.get("lng")
            if any(type(n) not in (int, float) or not math.isfinite(n) for n in (lat, lon)):
                continue
            if not -90 <= lat <= 90 or not -180 <= lon <= 180:
                continue
            title = str(entry.get("title") or "").strip()[:120]
            if not title or any(ord(c) < 32 for c in title):
                continue
            address = str(entry.get("address") or "").strip()[:160]
            parts = []
            for field in ("province", "city", "district"):
                v = str(entry.get(field) or "").strip()[:60]
                if v and not any(ord(c) < 32 for c in v) and v not in parts:
                    parts.append(v)
            items.append(
                {
                    "title": title,
                    "address": "" if any(ord(c) < 32 for c in address) else address,
                    "areaLabel": " · ".join(parts),
                    "latitude": lat,
                    "longitude": lon,
                }
            )
            if len(items) >= limit:
                break
        if not items:
            return {"available": False, "code": "FINDER_PLACE_AMBIGUOUS", "items": []}
        first = items[0]
        return {
            "available": True,
            "latitude": first["latitude"],
            "longitude": first["longitude"],
            "title": first["title"],
            "areaLabel": first["areaLabel"] or first["address"],
            "items": items,
            "pointSource": "geocoded",
            "spatialMeaning": "name-location-not-bird-presence",
            "source": {
                "provider": "腾讯位置服务",
                "url": "https://lbs.qq.com/",
                "retrievedAt": datetime.now(UTC).isoformat(),
            },
        }
    except (OSError, ValueError, TypeError, AttributeError):
        raise ServiceError("FINDER_PLACE_PROVIDER", "地名暂未匹配，请重试或在地图手动选点。", 502) from None


def provider_place(settings, name):
    """Official forward-geocoder fields; falls back to Tencent suggestion for short landmark names.

    https://github.com/TencentLBS/tencentmap-webservice-skill/blob/main/references/api-geocoder.md
    """
    params = {"address": name, "policy": "0", "key": settings.tencent_map_key.get_secret_value()}
    query = _sign_query(PATH, params, settings.tencent_map_secret.get_secret_value())
    try:
        with build_opener(NoRedirect()).open(
            HttpRequest("https://apis.map.qq.com" + PATH + "?" + query), timeout=3
        ) as response:
            raw = response.read(64001)
        if len(raw) > 64000:
            raise ValueError("size")
        value = json.loads(raw)
        if not isinstance(value, dict) or type(value.get("status")) is not int:
            raise ValueError("format")
        if value["status"] in (347, 348):
            return provider_suggest(settings, name)
        if value["status"] != 0:
            raise ValueError("provider")
        result = value.get("result")
        if not isinstance(result, dict):
            raise ValueError("result")
        point, components = result.get("location"), result.get("address_components", {})
        if not isinstance(point, dict) or not isinstance(components, dict):
            raise ValueError("point")
        lat, lon = point.get("lat"), point.get("lng")
        if any(type(n) not in (int, float) or not math.isfinite(n) for n in (lat, lon)):
            raise ValueError("coordinates")
        if not -90 <= lat <= 90 or not -180 <= lon <= 180:
            raise ValueError("coordinates")
        reliability, level = result.get("reliability"), result.get("level")
        similarity, deviation = result.get("similarity"), result.get("deviation")
        if (
            type(reliability) not in (int, float)
            or not 7 <= reliability <= 10
            or type(level) not in (int, float)
            or not 9 <= level <= 11
            or similarity is not None
            and (type(similarity) not in (int, float) or not 0.8 <= similarity <= 1)
            or deviation is not None
            and (type(deviation) not in (int, float) or not 0 <= deviation <= 2000)
        ):
            return {"available": False, "code": "FINDER_PLACE_AMBIGUOUS"}

        def text(value):
            if not isinstance(value, str) or len(value) > 120 or any(ord(c) < 32 for c in value):
                raise ValueError("label")
            return value.strip()

        title = text(result.get("title", ""))
        labels = list(dict.fromkeys(text(components.get(k, "")) for k in ("province", "city", "district")))
        # A geocoder match locates the supplied name. It does not validate a sighting.
        return {
            "available": True,
            "latitude": lat,
            "longitude": lon,
            "title": title or name,
            "areaLabel": " · ".join(label for label in labels if label),
            "pointSource": "geocoded",
            "spatialMeaning": "name-location-not-bird-presence",
            "source": {
                "provider": "腾讯位置服务",
                "url": "https://lbs.qq.com/",
                "retrievedAt": datetime.now(UTC).isoformat(),
            },
        }
    except (OSError, ValueError, TypeError, AttributeError):
        raise ServiceError("FINDER_PLACE_PROVIDER", "地名暂未匹配，请重试或在地图手动选点。", 502) from None


class FinderPlaces:
    def __init__(self, settings):
        self.settings = settings
        self.lock = RLock()
        self.slots = BoundedSemaphore(2)
        self.cache = OrderedDict()
        self.visits = OrderedDict()

    def lookup(self, owner, body, *, nearby=True):
        if not self.settings.tencent_map_key.get_secret_value():
            return {"version": 1, "available": False, "code": "FINDER_PLACE_NOT_CONFIGURED"}
        if any(ord(c) < 32 for c in body.name):
            raise ServiceError("INVALID_INPUT", "请使用完整的公共地点名称。", 422)
        now, key = monotonic(), (owner, body.name)
        with self.lock:
            visits = self.visits.setdefault(owner, deque())
            while visits and visits[0] < now - 60:
                visits.popleft()
            if len(visits) >= 20:
                raise ServiceError("FINDER_PLACE_QUOTA", "地点匹配较频繁，请稍后重试。", 429)
            visits.append(now)
            self.visits.move_to_end(owner)
            while len(self.visits) > 256:
                self.visits.popitem(last=False)
            cached = self.cache.get(key)
            if cached and cached[0] > now:
                self.cache.move_to_end(key)
                value, is_cached = dict(cached[1]), True
            else:
                value, is_cached = None, False
        if value is None:
            if not self.slots.acquire(blocking=False):
                raise ServiceError("FINDER_PLACE_BUSY", "地点匹配正忙，请稍后重试。", 503)
            try:
                value = provider_place(self.settings, body.name)
                if value["available"]:
                    with self.lock:
                        self.cache[key] = (monotonic() + 21600, value)
                        self.cache.move_to_end(key)
                        while len(self.cache) > 128:
                            self.cache.popitem(last=False)
            finally:
                self.slots.release()
        if (
            nearby
            and value["available"]
            and distance_km(body.latitude, body.longitude, value["latitude"], value["longitude"])
            > body.radius
        ):
            return {"version": 1, "available": False, "code": "FINDER_PLACE_OUTSIDE"}
        return {"version": 1, **value, "cached": is_cached, "queryName": body.name}


@router.post("/find-birds-place")
def find_birds_place(
    body: FinderPlaceRequest, request: Request, response: Response, database: DB, owner: Member
):
    if len(set(body.speciesIds)) != len(body.speciesIds):
        raise ServiceError("INVALID_INPUT", "鸟种不能重复", 422)
    context = catalogue_context(
        database,
        body.speciesIds,
        {"latitude": body.latitude, "longitude": body.longitude},
        body.radius,
        datetime.now(BEIJING).date(),
        include_places=False,
    )
    ensure_targets(context["species"])
    response.headers["Cache-Control"] = "private, no-store"
    return request.app.state.finder_places.lookup(owner, body)
