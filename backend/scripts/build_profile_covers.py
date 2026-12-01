from itertools import pairwise
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
CLIENT = ROOT / "miniprogram/miniprogram"
PHOTOS = {
    "woodland": ("*2080.JPG", (0.34, 0.13, 0.57, 0.92)),
    "waterside": ("*2079.JPG", (0.46, 0.22, 0.75, 0.92)),
    "golden-perch": ("*_108_132.jpg", (0.28, 0.17, 0.60, 0.92)),
    "leaf-light": ("*_109_132.jpg", (0.16, 0.37, 0.48, 0.92)),
    "sky-swallow": ("*_110_132.jpg", (0.30, 0.13, 0.83, 0.86)),
    "forest-tail": ("*_111_132.jpg", (0.09, 0.25, 0.58, 0.92)),
    "soaring-wings": ("*_113_132.jpg", (0.21, 0.34, 0.71, 0.78)),
    "autumn-perch": ("*_114_132.jpg", (0.09, 0.29, 0.67, 0.93)),
    "lakeside-wings": ("*_115_132.jpg", (0.36, 0.44, 0.89, 0.90)),
}


def frame_banner(photo, bounds, width):
    left, top, right, bottom = bounds
    height = round(width * 0.54)
    crop_height = min(photo.height, max(photo.width * height / width, (bottom - top) * photo.height / 0.79))
    center = (top + bottom) * photo.height / 2
    origin = round(max(0, min(photo.height - crop_height, center - crop_height / 2)))
    strip = photo.crop((0, origin, photo.width, origin + round(crop_height)))
    inner_left = round(max(0, left - 0.065) * photo.width)
    inner_right = round(min(1, right + 0.065) * photo.width)
    inner_width = round((inner_right - inner_left) * height / strip.height)
    margin_width = photo.width - (inner_right - inner_left)
    output_left = round((width - inner_width) * inner_left / margin_width)
    source_edges = (0, inner_left, inner_right, photo.width)
    output_edges = (0, output_left, output_left + inner_width, width)
    result = Image.new("RGB", (width, height))
    for (start, end), (dest, stop) in zip(pairwise(source_edges), pairwise(output_edges), strict=True):
        part = strip.crop((start, 0, end, strip.height))
        result.paste(part.resize((stop - dest, height), Image.Resampling.LANCZOS), (dest, 0))
    return result


def build():
    for preset, (pattern, bounds) in PHOTOS.items():
        (source,) = (ROOT / "image/background").glob(pattern)
        with Image.open(source) as original:
            photo = ImageOps.exif_transpose(original).convert("RGB")
        local = preset in {"woodland", "waterside"}
        if local:
            cover = CLIENT / "assets/covers" / f"{preset}.jpg"
            thumb = CLIENT / "field/assets/cover-thumbs" / f"{preset}.jpg"
        else:
            folder = ROOT / "backend/src/bird_business/preset_covers" / preset
            cover, thumb = folder / "cover.jpg", folder / "thumb.jpg"
        thumb.parent.mkdir(parents=True, exist_ok=True)
        left, top, right, bottom = bounds
        thumbnail = ImageOps.fit(photo, (240, 180), centering=((left + right) / 2, (top + bottom) / 2))
        thumbnail.save(thumb, quality=82, optimize=True)
        banner = frame_banner(photo, bounds, 760 if local else 1200)
        banner.save(cover, quality=72 if local else 85, optimize=True)


if __name__ == "__main__":
    build()
