from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from bird_business.community import ROOT

PRESETS = {
    "golden-perch": "枝头金羽",
    "leaf-light": "绿荫寻鸟",
    "sky-swallow": "晴空飞燕",
    "forest-tail": "林间长尾",
    "soaring-wings": "长空展翼",
    "autumn-perch": "秋枝小憩",
    "lakeside-wings": "湖畔振翅",
}
PREFIX = f"{ROOT}/publications/profile-covers"
router = APIRouter(prefix=PREFIX, tags=["profile-covers"])


def cover_catalogue():
    return [
        {"id": key, "name": name, "image": f"{PREFIX}/{key}/cover.jpg", "thumb": f"{PREFIX}/{key}/thumb.jpg"}
        for key, name in PRESETS.items()
    ]


@router.get("/{preset}/{size}.jpg")
def cover_image(preset: str, size: Literal["cover", "thumb"]):
    if preset not in PRESETS:
        raise HTTPException(404)
    path = Path(__file__).with_name("preset_covers") / preset / f"{size}.jpg"
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=86400"})
