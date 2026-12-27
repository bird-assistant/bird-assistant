"""Server-owned optional reverse geocoding. Return administrative labels, never inferred POIs."""

from __future__ import annotations

import hashlib
import json
import logging
from collections import OrderedDict, deque
from datetime import UTC, datetime
from threading import BoundedSemaphore, RLock
from time import monotonic
from typing import Literal
from urllib.parse import urlencode
from urllib.request import Request as HttpRequest
from urllib.request import build_opener

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

from bird_business.community import Member
from bird_business.offline_districts import DistrictIndex
from bird_business.trip_harness import NoRedirect
from bird_common.errors import ServiceError

router = APIRouter(prefix="/api/v1/map", tags=["place-labels"])
PATH = "/ws/geocoder/v1/"
PROVIDER = "腾讯位置服务"


class PlacePoint(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    system: Literal["GCJ-02", "WGS84"]


def provider_label(settings, point):
    """Fixed endpoint, optional server signature, bounded read and no redirects/POIs.

    https://github.com/TencentLBS/tencentmap-webservice-skill
    """
    parameters = {
        "location": f"{point.latitude:.6f},{point.longitude:.6f}",
        "coord_type": "5" if point.system == "GCJ-02" else "1",
        "get_poi": "0",
        "key": settings.tencent_map_key.get_secret_value(),
    }
    query = urlencode(sorted(parameters.items()))
    secret = settings.tencent_map_secret.get_secret_value()
    if secret:
        signature = hashlib.md5((PATH + "?" + query + secret).encode(), usedforsecurity=False).hexdigest()
        query += "&sig=" + signature
    request = HttpRequest("https://apis.map.qq.com" + PATH + "?" + query)
    try:
        with build_opener(NoRedirect()).open(request, timeout=3) as response:
            raw = response.read(64001)
        if len(raw) > 64000:
            raise ValueError("size")
        envelope = json.loads(raw)
        if not isinstance(envelope, dict) or type(envelope.get("status")) is not int:
            raise ValueError("format")
        if envelope["status"] != 0:
            raise ValueError("provider")
        result = envelope.get("result")
        if not isinstance(result, dict):
            raise ValueError("result")
        component = result.get("address_component")
        if not isinstance(component, dict):
            raise ValueError("component")

        def text(key):
            value = component.get(key, "")
            if not isinstance(value, str) or len(value) > 100 or any(ord(c) < 32 for c in value):
                raise ValueError("label")
            return value.strip()

        province, city, district = (text(key) for key in ("province", "city", "district"))
        labels = list(dict.fromkeys(value for value in (province, city, district) if value))
        if not labels:
            raise ValueError("empty")
        adcode = (result.get("ad_info") or {}).get("adcode", "")
        if not isinstance(adcode, str) or not adcode.isdigit() or len(adcode) > 12:
            adcode = ""
        return {
            "version": 1,
            "available": True,
            "label": " · ".join(labels),
            "province": province,
            "city": city,
            "district": district,
            "adcode": adcode,
            "precision": "district" if district else "city" if city else "province",
            "scope": "selected-centre",
            "source": {"provider": PROVIDER, "retrievedAt": datetime.now(UTC).isoformat()},
        }
    except (OSError, ValueError, TypeError, AttributeError):
        # Provider errors/URLs can contain the key. Never return or chain them into API logs.
        raise ServiceError("PLACE_PROVIDER", "区县暂未补全，所选地点仍保留，可稍后重试。", 502) from None


class PlaceLabels:
    def __init__(self, settings):
        self.settings = settings
        self.lock = RLock()
        self.slots = BoundedSemaphore(4)
        self.cache = OrderedDict()
        self.visits = OrderedDict()
        self.offline = None
        self._offline_tried = False
        if getattr(settings, "offline_districts", False) and not settings.tencent_map_key.get_secret_value():
            self._offline_tried = True
            try:
                self.offline = DistrictIndex()
            except (ImportError, OSError, ValueError, KeyError):
                logging.getLogger(__name__).exception("Offline district data unavailable")

    def _fallback_offline(self):
        if not getattr(self.settings, "offline_districts", False):
            return None
        with self.lock:
            if self.offline is not None:
                return self.offline
            if self._offline_tried:
                return None
            self._offline_tried = True
            try:
                self.offline = DistrictIndex()
            except (ImportError, OSError, ValueError, KeyError):
                logging.getLogger(__name__).exception("Offline district fallback unavailable")
                return None
            return self.offline

    @property
    def configured(self):
        return self.offline is not None or bool(self.settings.tencent_map_key.get_secret_value())

    def lookup(self, owner, point):
        if not self.configured:
            return {"version": 1, "available": False, "code": "PLACE_NOT_CONFIGURED"}
        now = monotonic()
        # Keep only the chosen-point administrative response in bounded process memory.
        key = (round(point.latitude, 6), round(point.longitude, 6), point.system)
        with self.lock:
            cached = self.cache.get(key)
            if cached and cached[0] > now:
                self.cache.move_to_end(key)
                return {**cached[1], "cached": True}
            visits = self.visits.setdefault(owner, deque())
            while visits and visits[0] < now - 60:
                visits.popleft()
            if len(visits) >= 20:
                raise ServiceError("PLACE_QUOTA", "区县查询较频繁，请稍后重试。", 429)
            visits.append(now)
            self.visits.move_to_end(owner)
            while len(self.visits) > 256:
                self.visits.popitem(last=False)
        if not self.slots.acquire(blocking=False):
            raise ServiceError("PLACE_BUSY", "区县查询正忙，所选地点仍保留。", 503)
        try:
            ttl = 21600
            if self.settings.tencent_map_key.get_secret_value():
                try:
                    value = provider_label(self.settings, point)
                except ServiceError:
                    fallback = self._fallback_offline()
                    if fallback is None:
                        raise
                    value = fallback.lookup(point)
                    ttl = 300
            else:
                value = self.offline.lookup(point)
            with self.lock:
                self.cache[key] = (monotonic() + ttl, value)
                self.cache.move_to_end(key)
                while len(self.cache) > 256:
                    self.cache.popitem(last=False)
            return {**value, "cached": False}
        finally:
            self.slots.release()


@router.post("/place-label")
def place_label(body: PlacePoint, request: Request, owner: Member):
    return request.app.state.place_labels.lookup(owner, body)
