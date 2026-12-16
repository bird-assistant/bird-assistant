"""Bounded, allowlisted browser view of an immutable portable book; no local metadata/history."""

from __future__ import annotations

import json
import math
import re

from bird_business import book_storage as b

DECORATIONS = {
    "leaf",
    "sprig",
    "fern",
    "ginkgo",
    "flower",
    "blossom",
    "grass",
    "branch",
    "tit",
    "egret",
    "swallow",
    "feather",
    "butterfly",
    "stamp",
    "postmark",
    "tape",
    "frame",
    "label",
    "cloudlet",
    "sun",
    "moon",
    "star",
    "waves",
    "compass",
}
PAPERS = {"plain", "fiber", "botanical", "pressed", "parchment", "wash", "linen", "grid", "dots", "ruled"}
FONTS = {"serif", "sans", "hand", "brush", "running", "cursive", "fangsong", "mono"}


def number(value, minimum, maximum):
    if type(value) not in (int, float) or not math.isfinite(value) or not minimum <= value <= maximum:
        raise ValueError("number")
    return value


def text(value, maximum):
    if not isinstance(value, str) or len(value) > maximum:
        raise ValueError("text")
    return value


def color(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})", value
    ):
        raise ValueError("color")
    return value


def flag(value):
    if type(value) is not bool:
        raise ValueError("boolean")
    return value


def one_of(value, choices):
    if value not in choices:
        raise ValueError("choice")
    return value


def manifest(db, row):
    reader = b.Reader(db, row["id"], row["bytes"])
    if reader.read(8) != b"BIRDRO01":
        raise ValueError("magic")
    size = reader.u32()
    if not 1 <= size <= b.MAX_META:
        raise ValueError("manifest")
    raw = reader.read(size)
    if b.checksum(raw) != reader.u32():
        raise ValueError("checksum")
    value = json.loads(raw, object_pairs_hook=b.strict_object, parse_constant=b.invalid_constant)
    position, media = reader.position, {}
    for entry in value["media"]:
        if entry["id"] in media:
            raise ValueError("duplicate media")
        media[entry["id"]] = {**entry, "offset": position}
        position += entry["size"] + 4
    if position != row["bytes"]:
        raise ValueError("archive length")
    return value, media


def source(value, media):
    if not isinstance(value, str) or not value.startswith("bird-readonly:") or value[14:] not in media:
        raise ValueError("media reference")
    return value[14:]


def style(value, fallback):
    if value is None:
        value = {}
    return {
        "fontSize": number(value.get("fontSize", fallback["fontSize"]), 1, 1000),
        "font": one_of(value.get("font", fallback["font"]), FONTS),
        "color": color(value.get("color", fallback["color"])),
        "bold": flag(value.get("bold", fallback["bold"])),
        "italic": flag(value.get("italic", fallback["italic"])),
        "underline": flag(value.get("underline", fallback["underline"])),
        "textAlign": one_of(value.get("textAlign", fallback["textAlign"]), {"left", "center", "right"}),
    }


def element(value, media):
    kind = one_of(value["type"], {"photo", "text", "audio", "video"} | DECORATIONS)
    item = {
        "id": text(value["id"], 200),
        "type": kind,
        **{k: number(value[k], -12000 if k in {"x", "y"} else 1, 12000) for k in ["x", "y", "w", "h"]},
        "rotation": number(value.get("rotation", 0), -3600, 3600),
        "opacity": number(value.get("opacity", 1), 0, 1),
        "color": color(value.get("color", "#285b49")),
    }
    if kind == "text":
        base = {
            "fontSize": number(value.get("fontSize", 24), 1, 500),
            "font": one_of(value.get("font", "serif"), FONTS),
            "color": item["color"],
            "bold": flag(value.get("bold", False)),
            "italic": flag(value.get("italic", False)),
            "underline": flag(value.get("underline", False)),
            "textAlign": one_of(value.get("textAlign", "left"), {"left", "center", "right"}),
        }
        maximum = value.get("maxLines", 0)
        if type(maximum) is not int or not 0 <= maximum <= 10000:
            raise ValueError("lines")
        item.update(
            title=text(value.get("title", ""), 1000),
            text=text(value.get("text", ""), 40000),
            maxLines=maximum,
            titleStyle=style(
                value.get("titleStyle"),
                {
                    **base,
                    "fontSize": value.get("titleSize", math.floor(base["fontSize"] * 1.3 + 0.5)),
                    "bold": True,
                },
            ),
            bodyStyle=style(value.get("bodyStyle"), base),
        )
    if kind == "photo":
        item.update(
            src=source(value["src"], media),
            zoom=number(value.get("zoom", 1), 0.01, 100),
            cropX=number(value.get("cropX", 50), 0, 100),
            cropY=number(value.get("cropY", 50), 0, 100),
            photoFit=one_of(value.get("photoFit", "cover"), {"cover", "stretch"}),
            customFrame=any(
                k in value for k in ["borderWidth", "borderColor", "cornerRadius", "photoShadow"]
            ),
            borderWidth=number(value.get("borderWidth", 6), 0, 100),
            borderColor=color(value.get("borderColor", "#fffef9")),
            cornerRadius=number(value.get("cornerRadius", 0), 0, 2000),
            photoShadow=one_of(value.get("photoShadow", "none"), {"none", "soft", "lift"}),
        )
    if kind in {"audio", "video"}:
        clip = value["media"]
        duration = number(clip["duration"], 0.25, 60 if kind == "video" else 300)
        start, end = number(clip["start"], 0, duration), number(clip["end"], 0.25, duration + 0.05)
        if end - start < 0.25:
            raise ValueError("clip bounds")
        item.update(
            src=source(value["src"], media),
            media={
                "title": text(clip["title"], 120),
                "duration": duration,
                "start": start,
                "end": end,
                "loop": flag(clip["loop"]),
                "muted": flag(clip["muted"]),
                "poster": source(clip["poster"], media) if clip.get("poster") else "",
            },
        )
    return item


def pages(document, media):
    width, height = number(document["width"], 1, 4000), number(document["height"], 1, 6000)
    result = []
    source_pages = (
        document["pages"] if document["version"] == 2 else [{**document, "id": document["id"] + "-page"}]
    )
    if not 1 <= len(source_pages) <= 32:
        raise ValueError("page count")
    total = 0
    for page in source_pages:
        if not isinstance(page["elements"], list) or len(page["elements"]) > 300:
            raise ValueError("elements")
        total += len(page["elements"])
        item = {
            "id": text(page["id"], 200),
            "width": width,
            "height": height,
            "background": color(page["background"]),
            "paper": page.get("paper") if page.get("paper") in PAPERS else "plain",
            "elements": [element(value, media) for value in page["elements"]],
            "strokes": [],
        }
        background = page.get("backgroundImage")
        if background:
            item["backgroundImage"] = {
                "src": source(background["src"], media),
                **{k: number(background[k], 0, 1) for k in ["darken", "lighten", "textureOpacity"]},
                "zoom": number(background["zoom"], 1, 3),
                "cropX": number(background["cropX"], 0, 100),
                "cropY": number(background["cropY"], 0, 100),
            }
        strokes = page.get("strokes", [])
        if not isinstance(strokes, list) or len(strokes) > 64:
            raise ValueError("strokes")
        for stroke in strokes:
            points = stroke["points"]
            if not isinstance(points, list) or not 1 <= len(points) <= 256:
                raise ValueError("ink points")
            item["strokes"].append(
                {
                    "tool": one_of(stroke["tool"], {"pen", "marker"}),
                    "color": color(stroke["color"]),
                    "width": number(stroke["width"], 1, 48),
                    "softness": number(stroke.get("softness", 0), 0, 1),
                    "points": [
                        [number(p[0], 0, width), number(p[1], 0, height)] for p in points if len(p) == 2
                    ],
                }
            )
            if len(item["strokes"][-1]["points"]) != len(points):
                raise ValueError("ink point")
        result.append(item)
    if total > 1200 or len({p["id"] for p in result}) != len(result):
        raise ValueError("book bounds")
    return result


def view(db, row):
    try:
        value, media = manifest(db, row)
        document = value["document"]
        result = {
            "title": text(document["title"], 1000),
            "pages": pages(document, media),
            "media": [
                {"id": key, "bytes": item["size"], "extension": item["extension"]}
                for key, item in media.items()
            ],
            "playback": document.get("playback", {"version": 1, "mode": "single"}),
        }
        return result
    except (ValueError, TypeError, KeyError, AttributeError, IndexError, RecursionError):
        raise b.error(
            "WEB_BOOK_FORMAT", "这份整本暂不能在网页完整显示；原文件保留，可回小程序阅读。", 422
        ) from None
