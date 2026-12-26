"""A consented Tencent viewport. No provider URLs, API keys or disk cache on Android."""

import base64
import hashlib
from collections import OrderedDict, deque
from io import BytesIO
from threading import BoundedSemaphore, Lock
from time import monotonic
from urllib.parse import urlencode
from urllib.request import Request as HttpRequest
from urllib.request import build_opener

from fastapi import APIRouter, Request, Response
from PIL import Image
from pydantic import BaseModel, ConfigDict, Field

from bird_business.community import Member
from bird_business.place_labels import PlacePoint
from bird_business.trip_harness import NoRedirect
from bird_common.errors import ServiceError

router = APIRouter(prefix="/api/v1/community/android/map")
PATH = "/ws/staticmap/v2/"


class Viewport(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    latitude: float = Field(ge=-85, le=85)
    longitude: float = Field(ge=-180, le=180)
    zoom: int = Field(ge=3, le=18)
    width: int = Field(ge=64, le=960)
    height: int = Field(ge=64, le=960)


class PlaceName(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=2, max_length=64)


def image(settings, view):
    params = {
        "key": settings.tencent_map_key.get_secret_value(),
        "center": f"{view.latitude:.6f},{view.longitude:.6f}",
        "size": f"{view.width}*{view.height}",
        "scale": "1",
        "zoom": str(view.zoom),
    }
    query = urlencode(sorted(params.items()), safe=",*")
    secret = settings.tencent_map_secret.get_secret_value()
    if secret:
        query += (
            "&sig=" + hashlib.md5((PATH + "?" + query + secret).encode(), usedforsecurity=False).hexdigest()
        )
    try:
        with build_opener(NoRedirect()).open(
            HttpRequest("https://apis.map.qq.com" + PATH + "?" + query), timeout=5
        ) as r:
            raw = r.read(1_350_001)
        if len(raw) > 1_350_000:
            raise ValueError()
        with Image.open(BytesIO(raw), formats=["PNG", "JPEG"]) as frame:
            if frame.size != (view.width, view.height):
                raise ValueError()
            mime = Image.MIME[frame.format]
            frame.verify()
        return {"image": "data:" + mime + ";base64," + base64.b64encode(raw).decode("ascii")}
    except (OSError, ValueError, Image.DecompressionBombError, SyntaxError):
        raise ServiceError("MAP_UNAVAILABLE", "底图暂不可用", 502) from None


class MapBudget:
    def __init__(self):
        self.lock = Lock()
        self.slots = BoundedSemaphore(4)
        self.calls = OrderedDict()

    def take(self, owner):
        with self.lock:
            now = monotonic()
            for key, limit in [(owner, 45), (None, 180)]:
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


@router.post("/viewport")
def viewport(body: Viewport, request: Request, response: Response, owner: Member):
    state = request.app.state
    if not state.settings.tencent_map_key.get_secret_value():
        raise ServiceError("MAP_DISABLED", "腾讯地图尚未配置", 503)
    budget = state.android_map_budget
    budget.take(owner)
    if not budget.slots.acquire(blocking=False):
        raise ServiceError("MAP_BUSY", "稍后再试", 503)
    try:
        response.headers["Cache-Control"] = "private, no-store"
        return image(state.settings, body)
    finally:
        budget.slots.release()


@router.post("/place")
def place(body: PlaceName, request: Request, response: Response, owner: Member):
    response.headers["Cache-Control"] = "private, no-store"
    return request.app.state.finder_places.lookup(owner, body, nearby=False)


@router.post("/district")
def district(body: PlacePoint, request: Request, response: Response, owner: Member):
    response.headers["Cache-Control"] = "private, no-store"
    return request.app.state.place_labels.lookup(owner, body)
