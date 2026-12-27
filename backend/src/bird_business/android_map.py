"""A consented Tencent viewport, place lookup, and district proxy. No API keys on Android."""

import base64
import hashlib
from collections import OrderedDict, deque
from io import BytesIO
from threading import BoundedSemaphore, Lock
from time import monotonic
from typing import Literal
from urllib.parse import urlencode
from urllib.request import Request as HttpRequest
from urllib.request import build_opener

from fastapi import APIRouter, Request, Response
from PIL import Image
from pydantic import BaseModel, ConfigDict, Field

from bird_business.community import Member
from bird_business.finder_places import provider_suggest
from bird_business.place_labels import PlacePoint
from bird_business.trip_harness import NoRedirect
from bird_common.errors import ServiceError

router = APIRouter(prefix="/api/v1/community/android/map")
public_router = APIRouter(prefix="/api/v1/map/public")
PATH = "/ws/staticmap/v2/"


class Viewport(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    latitude: float = Field(ge=-85, le=85)
    longitude: float = Field(ge=-180, le=180)
    zoom: int = Field(ge=3, le=18)
    width: int = Field(ge=64, le=960)
    height: int = Field(ge=64, le=960)
    scale: Literal[1, 2] = 1
    maptype: Literal["roadmap", "satellite", "hybrid"] = "roadmap"


class PlaceName(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=2, max_length=64)


def image(settings, view):
    params = {
        "key": settings.tencent_map_key.get_secret_value(),
        "center": f"{view.latitude:.6f},{view.longitude:.6f}",
        "size": f"{view.width}*{view.height}",
        "scale": str(view.scale),
        "zoom": str(view.zoom),
    }
    if view.maptype != "roadmap":
        params["maptype"] = view.maptype
    query = urlencode(sorted(params.items()), safe=",*")
    secret = settings.tencent_map_secret.get_secret_value()
    if secret:
        query += (
            "&sig=" + hashlib.md5((PATH + "?" + query + secret).encode(), usedforsecurity=False).hexdigest()
        )
    max_bytes = 2_600_000 if view.scale == 2 else 1_350_000
    expected_size = (view.width * view.scale, view.height * view.scale)
    try:
        with build_opener(NoRedirect()).open(
            HttpRequest("https://apis.map.qq.com" + PATH + "?" + query), timeout=5
        ) as r:
            raw = r.read(max_bytes + 1)
        if len(raw) > max_bytes:
            raise ValueError()
        with Image.open(BytesIO(raw), formats=["PNG", "JPEG"]) as frame:
            if frame.size != expected_size:
                raise ValueError()
            mime = Image.MIME[frame.format]
            frame.verify()
        return {
            "image": "data:" + mime + ";base64," + base64.b64encode(raw).decode("ascii"),
            "scale": view.scale,
            "maptype": view.maptype,
        }
    except (OSError, ValueError, Image.DecompressionBombError, SyntaxError):
        raise ServiceError("MAP_UNAVAILABLE", "底图暂不可用", 502) from None


class MapBudget:
    def __init__(self):
        self.lock = Lock()
        self.slots = BoundedSemaphore(4)
        self.calls = OrderedDict()

    def take(self, owner, *, per_owner=45):
        with self.lock:
            now = monotonic()
            for key, limit in [(owner, per_owner), (None, 180)]:
                counts = self.calls.setdefault(key, deque())
                self.calls.move_to_end(key)
                while counts and counts[0] < now - 60:
                    counts.popleft()
                if len(counts) >= limit:
                    raise ServiceError("MAP_QUOTA", "稍后再试", 429)
            self.calls[owner].append(now)
            self.calls[None].append(now)
            while len(self.calls) > 512:
                self.calls.popitem(last=False)


def _public_owner(request: Request) -> str:
    forwarded = (request.headers.get("x-forwarded-for") or "").split(",", 1)[0].strip()
    host = forwarded or (request.client.host if request.client else "unknown")
    return "ip:" + host[:64]


def _viewport_response(state, body: Viewport, response: Response, owner: str, *, per_owner: int = 45):
    if not state.settings.tencent_map_key.get_secret_value():
        raise ServiceError("MAP_DISABLED", "腾讯地图尚未配置", 503)
    budget = state.android_map_budget
    budget.take(owner, per_owner=per_owner)
    if not budget.slots.acquire(blocking=False):
        raise ServiceError("MAP_BUSY", "稍后再试", 503)
    try:
        response.headers["Cache-Control"] = "private, no-store"
        return image(state.settings, body)
    finally:
        budget.slots.release()


def _place_response(state, body: PlaceName, response: Response, owner: str, *, per_owner: int = 20):
    response.headers["Cache-Control"] = "private, no-store"
    if not state.finder_places.settings.tencent_map_key.get_secret_value():
        return state.finder_places.lookup(owner, body, nearby=False)
    state.android_map_budget.take("place:" + owner, per_owner=per_owner)
    # Try geocoder first (higher free quota + 6h cache); geocoder automatically falls back
    # to Tencent Place Suggestion when a short landmark name lacks a city prefix (status 347/348).
    try:
        resolved = state.finder_places.lookup(owner, body, nearby=False)
        if resolved.get("available"):
            return resolved
    except ServiceError:
        pass
    suggested = provider_suggest(state.settings, body.name, limit=5)
    if suggested.get("available"):
        return {"version": 1, **suggested, "cached": False, "queryName": body.name}
    return {"version": 1, "available": False, "code": "FINDER_PLACE_AMBIGUOUS", "queryName": body.name}


@router.post("/viewport")
def viewport(body: Viewport, request: Request, response: Response, owner: Member):
    return _viewport_response(request.app.state, body, response, owner)


@router.post("/place")
def place(body: PlaceName, request: Request, response: Response, owner: Member):
    return _place_response(request.app.state, body, response, owner)


@router.post("/district")
def district(body: PlacePoint, request: Request, response: Response, owner: Member):
    response.headers["Cache-Control"] = "private, no-store"
    return request.app.state.place_labels.lookup(owner, body)


@public_router.post("/viewport")
def public_viewport(body: Viewport, request: Request, response: Response):
    return _viewport_response(request.app.state, body, response, _public_owner(request), per_owner=35)


@public_router.post("/place")
def public_place(body: PlaceName, request: Request, response: Response):
    return _place_response(request.app.state, body, response, _public_owner(request), per_owner=18)


@public_router.post("/district")
def public_district(body: PlacePoint, request: Request, response: Response):
    owner = _public_owner(request)
    request.app.state.android_map_budget.take("district:" + owner, per_owner=20)
    response.headers["Cache-Control"] = "private, no-store"
    return request.app.state.place_labels.lookup(owner, body)
