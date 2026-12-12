from __future__ import annotations

import math

from PIL import Image, ImageStat

from bird_vision.domain import Box


def crop_bird_square(
    image: Image.Image,
    box: Box,
    *,
    padding_ratio: float = 0.15,
    small_side_px: int = 80,
    small_padding_ratio: float = 0.22,
    max_side_px: int = 1024,
) -> Image.Image:
    """Return a centered 1:1 square bird crop so CLIP CenterCrop never clips head or tail."""
    width, height = image.size
    effective_padding = (
        max(padding_ratio, small_padding_ratio) if box.short_side < small_side_px else padding_ratio
    )
    padded_w = max(1.0, box.width * (1.0 + 2.0 * effective_padding))
    padded_h = max(1.0, box.height * (1.0 + 2.0 * effective_padding))
    side = max(1, math.ceil(max(padded_w, padded_h)))

    center_x = (box.x1 + box.x2) / 2.0
    center_y = (box.y1 + box.y2) / 2.0
    left = int(math.floor(center_x - side / 2.0))
    top = int(math.floor(center_y - side / 2.0))
    right = left + side
    bottom = top + side

    src_left = max(0, left)
    src_top = max(0, top)
    src_right = min(width, right)
    src_bottom = min(height, bottom)
    if src_right <= src_left or src_bottom <= src_top:
        src_left = max(0, min(width - 1, int(box.x1)))
        src_top = max(0, min(height - 1, int(box.y1)))
        src_right = min(width, max(src_left + 1, int(math.ceil(box.x2))))
        src_bottom = min(height, max(src_top + 1, int(math.ceil(box.y2))))

    # Bound the backing square before padding even a very wide or tall detection.
    limit = max(1, min(side, max_side_px))
    scale = limit / side
    bounds = (src_left, src_top, src_right, src_bottom)
    if limit == side:
        visible = image.crop(bounds)
    else:
        size = (
            max(1, round((src_right - src_left) * scale)),
            max(1, round((src_bottom - src_top) * scale)),
        )
        visible = image.resize(size, Image.Resampling.LANCZOS, box=bounds)
    if bounds == (left, top, right, bottom):
        return visible
    try:
        mean = ImageStat.Stat(visible).mean
        fill = tuple(max(0, min(255, int(round(channel)))) for channel in mean[:3])
        if len(fill) < 3:
            fill = (127, 127, 127)
        crop = Image.new("RGB", (limit, limit), fill)
        x = max(0, min(limit - visible.width, round((src_left - left) * scale)))
        y = max(0, min(limit - visible.height, round((src_top - top) * scale)))
        crop.paste(visible, (x, y))
        return crop
    finally:
        visible.close()
