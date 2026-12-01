from itertools import pairwise
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
CLIENT = ROOT / "miniprogram/miniprogram"
PHOTOS = {
    "woodland": ("*2080.JPG", (.34, .13, .57, .92)),
    "waterside": ("*2079.JPG", (.46, .22, .75, .92)),
    "golden-perch": ("*_108_132.jpg", (.28, .17, .60, .92)),
    "leaf-light": ("*_109_132.jpg", (.16, .37, .48, .92)),
    "sky-swallow": ("*_110_132.jpg", (.30, .13, .83, .86)),
    "forest-tail": ("*_111_132.jpg", (.09, .25, .58, .92)),
    "soaring-wings": ("*_113_132.jpg", (.21, .34, .71, .78)),
    "autumn-perch": ("*_114_132.jpg", (.09, .29, .67, .93)),
    "lakeside-wings": ("*_115_132.jpg", (.36, .44, .89, .90)),
}


def frame_banner(photo, bounds, width):
    left, top, right, bottom = bounds
    height = round(width * .54)
    crop_height = min(photo.height, max(photo.width * height / width, (bottom - top) * photo.height / .79))
    center = (top + bottom) * photo.height / 2
    origin = round(max(0, min(photo.height - crop_height, center - crop_height / 2)))
    strip = photo.crop((0, origin, photo.width, origin + round(crop_height)))
    inner_left = round(max(0, left - .065) * photo.width)
    inner_right = round(min(1, right + .065) * photo.width)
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
        source, = (ROOT / "image/background").glob(pattern)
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
