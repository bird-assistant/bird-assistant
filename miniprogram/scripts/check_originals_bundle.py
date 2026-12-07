"""Independently check a .birdoriginals file; hashes prove integrity, not authorship."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import shutil
import struct
import subprocess
import tempfile
from pathlib import Path

MIB = 1024 * 1024
MAX_META = 524288
CHUNK = 262144


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_object(pairs):
    value = {}
    for key, item in pairs:
        require(key not in value, "duplicate JSON key")
        value[key] = item
    return value


def decode(raw):
    def invalid_constant(_):
        raise ValueError("nonfinite JSON number")

    return json.loads(
        raw.decode("utf-8"),
        object_pairs_hook=unique_object,
        parse_constant=invalid_constant,
    )


def fields(value, names):
    return type(value) is dict and set(value) == set(names)


def text(value, limit):
    return isinstance(value, str) and len(value) <= limit


def digest(value):
    return (
        isinstance(value, str)
        and len(value) == 64
        and all(c in "0123456789abcdef" for c in value)
    )


def integer(value):
    return type(value) is int


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def reference(value, kind):
    if value is None:
        return
    require(
        fields(
            value,
            [
                "analysisId",
                "kind",
                "state",
                "reason",
                "candidates",
                "subjects",
                "model",
                "example",
            ],
        ),
        "reference has unsupported context or authority fields",
    )
    require(kind != "video" and value["kind"] == kind, "wrong reference modality")
    require(
        text(value["analysisId"], 128) and value["analysisId"],
        "bad historical analysis id",
    )
    require(
        value["state"] in ("candidate", "unknown") and type(value["example"]) is bool,
        "bad reference state",
    )
    require(text(value["reason"], 200), "bad historical reason")
    model = value["model"]
    require(
        type(model) is dict
        and {"name", "backend"}
        <= set(model)
        <= {"name", "backend", "revision", "catalogVersion"},
        "bad model fields",
    )
    for key, limit in [
        ("name", 200),
        ("backend", 100),
        ("revision", 200),
        ("catalogVersion", 200),
    ]:
        require(
            key not in model or text(model[key], limit), "bad historical model text"
        )

    def candidates(rows):
        require(type(rows) is list and len(rows) <= 5, "too many historical candidates")
        ranks = set()
        for row in rows:
            require(
                fields(
                    row,
                    [
                        "rank",
                        "speciesId",
                        "scientificName",
                        "name",
                        "score",
                        "scoreType",
                        "scoreText",
                        "mapped",
                    ],
                ),
                "bad historical candidate fields",
            )
            require(
                integer(row["rank"])
                and 0 < row["rank"] <= 10000
                and row["rank"] not in ranks,
                "bad candidate rank",
            )
            ranks.add(row["rank"])
            require(
                row["speciesId"] is None or text(row["speciesId"], 128),
                "bad species id",
            )
            require(
                text(row["scientificName"], 200)
                and text(row["name"], 200)
                and text(row["scoreText"], 200),
                "bad candidate text",
            )
            require(
                number(row["score"])
                and 0 <= row["score"] <= 1
                and type(row["mapped"]) is bool,
                "bad native score",
            )
            scales = (
                ["birdnet_confidence", "mock"]
                if kind == "audio"
                else ["relative_similarity", "dongniao_confidence", "mock"]
            )
            require(row["scoreType"] in scales, "wrong native score scale")

    candidates(value["candidates"])
    require(
        value["state"] != "candidate" or value["candidates"],
        "missing historical candidates",
    )
    subjects = value["subjects"]
    require(
        type(subjects) is list
        and len(subjects) <= 32
        and (kind != "audio" or not subjects),
        "bad historical targets",
    )
    ranks = set()
    for subject in subjects:
        require(
            fields(subject, ["rank", "state", "reason", "box", "candidates"]),
            "bad historical target fields",
        )
        require(
            integer(subject["rank"])
            and 0 < subject["rank"] <= 10000
            and subject["rank"] not in ranks,
            "bad historical target rank",
        )
        ranks.add(subject["rank"])
        require(
            subject["state"] in ("candidate", "unknown")
            and text(subject["reason"], 200),
            "bad target state",
        )
        box = subject["box"]
        require(fields(box, ["x1", "y1", "x2", "y2"]), "bad target box")
        require(
            all(number(v) and 0 <= v <= 1 for v in box.values()), "bad normalized box"
        )
        require(box["x1"] < box["x2"] and box["y1"] < box["y2"], "empty normalized box")
        candidates(subject["candidates"])
        require(
            subject["state"] != "candidate" or subject["candidates"],
            "missing target candidates",
        )


def media_check(path, item, scope):
    if item["kind"] == "photo":
        from PIL import Image

        with Image.open(path) as image:
            require(
                image.width > 0
                and image.height > 0
                and image.width * image.height <= 52000000,
                "decoded image exceeds bounds",
            )
            require(
                image.format
                == {"jpg": "JPEG", "png": "PNG", "webp": "WEBP"}[item["extension"]],
                "wrong decoded image format",
            )
            image.verify()
        return
    probe = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_format",
            "-show_streams",
            "-of",
            "json",
            str(path),
        ],
        check=True,
        capture_output=True,
        text=True,
        timeout=20,
    )
    result = json.loads(probe.stdout)
    tracks = [s for s in result["streams"] if s["codec_type"] == item["kind"]]
    require(tracks, "missing declared media track")
    duration = float(result["format"]["duration"])
    require(math.isfinite(duration) and duration >= 0, "invalid decoded media duration")
    if item["kind"] == "video":
        require(0.25 <= duration <= 10.05, "decoded video duration exceeds bounds")
        require(
            0 < tracks[0]["width"] * tracks[0]["height"] <= 3840 * 2160,
            "decoded video dimensions exceed bounds",
        )
    elif scope == "studio":
        require(duration <= 60.05, "decoded studio recording duration exceeds bounds")


def verify(path: Path, decode_media=False, extract: Path | None = None):
    if extract is not None:
        require(
            not extract.exists(),
            "extraction directory already exists; choose a new directory",
        )
    total = path.stat().st_size
    require(92 <= total <= 106 * MIB + MAX_META + 76, "file size outside bounds")
    with (
        path.open("rb") as file,
        tempfile.TemporaryDirectory(prefix="bird-originals-") as temporary,
    ):
        require(file.read(8) == b"BIRDOR01", "wrong originals magic")
        length_raw = file.read(4)
        require(len(length_raw) == 4, "missing metadata length")
        length = struct.unpack("<I", length_raw)[0]
        require(
            0 < length <= MAX_META and length + 76 <= total,
            "metadata length outside bounds",
        )
        raw = file.read(length)
        seal = file.read(64).decode("ascii")
        require(
            digest(seal) and hashlib.sha256(raw).hexdigest() == seal,
            "metadata SHA256 mismatch",
        )
        info = decode(raw)
        require(
            fields(
                info,
                [
                    "kind",
                    "version",
                    "scope",
                    "owner",
                    "service",
                    "created",
                    "title",
                    "body",
                    "anonymous",
                    "items",
                ],
            ),
            "unsupported metadata fields",
        )
        require(
            info["kind"] == "bird-assistant-originals"
            and type(info["version"]) is int
            and info["version"] == 1,
            "unsupported version",
        )
        require(info["scope"] in ("studio", "encounter"), "unsupported scope")
        require(
            isinstance(info["owner"], str)
            and info["owner"].startswith("bird_")
            and len(info["owner"]) == 37
            and all(c in "0123456789abcdef" for c in info["owner"][5:]),
            "bad account binding",
        )
        require(
            digest(info["service"])
            and text(info["created"], 100)
            and text(info["title"], 100)
            and text(info["body"], 2000),
            "bad metadata text",
        )
        require(
            type(info["anonymous"]) is bool
            and (info["scope"] != "encounter" or not info["anonymous"]),
            "bad anonymous flag",
        )
        items = info["items"]
        require(
            type(items) is list
            and 0 < len(items) <= (3 if info["scope"] == "studio" else 5),
            "item count outside bounds",
        )
        rows = []
        for index, item in enumerate(items):
            require(
                fields(
                    item,
                    [
                        "kind",
                        "name",
                        "extension",
                        "bytes",
                        "sha256",
                        "width",
                        "height",
                        "duration",
                        "capturedAt",
                        "reference",
                    ],
                ),
                "unsupported item fields",
            )
            kind, extension, count = item["kind"], item["extension"], item["bytes"]
            require(
                kind in ("photo", "audio", "video")
                and not (info["scope"] == "encounter" and kind == "video"),
                "unsupported media kind",
            )
            require(
                text(item["name"], 100 if info["scope"] == "studio" else 120)
                and text(item["capturedAt"], 100),
                "bad item text",
            )
            require(
                integer(count)
                and 16
                <= count
                <= (
                    24
                    if kind == "photo"
                    else 10
                    if info["scope"] == "encounter"
                    else 16
                )
                * MIB,
                "original size outside bounds",
            )
            require(
                digest(item["sha256"])
                and integer(item["width"])
                and integer(item["height"])
                and number(item["duration"]),
                "bad media measurements",
            )
            if kind == "photo":
                require(
                    extension in ("jpg", "png", "webp")
                    and item["duration"] == 0
                    and item["width"] > 0
                    and item["height"] > 0
                    and item["width"] * item["height"] <= 52000000,
                    "bad photo measurements",
                )
            elif kind == "video":
                require(
                    extension == "mp4"
                    and 0.25 <= item["duration"] <= 10.05
                    and item["width"] > 0
                    and item["height"] > 0
                    and item["width"] * item["height"] <= 3840 * 2160,
                    "bad video measurements",
                )
            else:
                require(
                    extension in ("wav", "mp3", "m4a", "aac", "ogg")
                    and not (info["scope"] == "encounter" and extension == "ogg")
                    and item["width"] == item["height"] == 0,
                    "bad audio measurements",
                )
                require(
                    0 <= item["duration"] <= 60.05
                    if info["scope"] == "studio"
                    else item["duration"] == 0,
                    "bad recording duration",
                )
            require(
                info["scope"] != "studio" or item["reference"] is None,
                "studio archive contains inference",
            )
            reference(item["reference"], kind)
            remaining, computed = count, hashlib.sha256()
            target = Path(temporary) / f"{index}.{extension}"
            with target.open("wb") as output:
                while remaining:
                    part = file.read(min(remaining, CHUNK))
                    require(part, "truncated original")
                    remaining -= len(part)
                    computed.update(part)
                    if decode_media or extract is not None:
                        output.write(part)
            require(computed.hexdigest() == item["sha256"], "original SHA256 mismatch")
            if decode_media:
                media_check(target, item, info["scope"])
            rows.append({"kind": kind, "bytes": count, "sha256": computed.hexdigest()})
        require(not file.read(1), "trailing bytes after declared originals")
        require(
            sum(r["bytes"] for r in rows)
            <= (64 if info["scope"] == "studio" else 106) * MIB,
            "combined originals exceed bounds",
        )
        if info["scope"] == "encounter":
            require(
                sum(r["kind"] == "photo" for r in rows) <= 4
                and sum(r["kind"] == "audio" for r in rows) <= 1,
                "encounter exceeds modality bounds",
            )
        result = {
            "format": "birdoriginals-v1",
            "scope": info["scope"],
            "bytes": total,
            "seal": seal,
            "files": rows,
            "mediaDecoded": decode_media,
            "integrity": "passed",
            "authorshipOrInferenceAuthenticity": "not established",
        }

        if extract is not None:
            # An exclusive new directory and exclusive output names never overwrite user files.
            # If a later write fails, keep the partial directory without a success receipt.
            extract.mkdir(parents=True, exist_ok=False)
            for index, item in enumerate(items):
                filename = f"{index + 1:03d}-{item['kind']}.{item['extension']}"
                with (
                    (Path(temporary) / f"{index}.{item['extension']}").open(
                        "rb"
                    ) as source,
                    (extract / filename).open("xb") as output,
                ):
                    shutil.copyfileobj(source, output, CHUNK)
                with (extract / filename).open("rb") as verified:
                    require(
                        hashlib.file_digest(verified, "sha256").hexdigest()
                        == item["sha256"],
                        "extracted original SHA256 mismatch",
                    )
                result["files"][index]["file"] = filename
            with (extract / "manifest.json").open("xb") as output:
                output.write(raw)
            with (extract / "notes.txt").open("x", encoding="utf-8") as output:
                output.write(info["title"] + "\n\n" + info["body"])
            result["extractedTo"] = str(extract)
            with (extract / "verification.json").open("x", encoding="utf-8") as output:
                json.dump(result, output, ensure_ascii=False, indent=2)
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    parser.add_argument(
        "--media",
        action="store_true",
        help="also decode images and probe media using Pillow/ffprobe",
    )
    parser.add_argument(
        "--extract",
        type=Path,
        help="after validation, extract originals and notes into a NEW directory",
    )
    args = parser.parse_args()
    try:
        result = verify(args.path, args.media, args.extract)
    except (
        ValueError,
        OSError,
        KeyError,
        TypeError,
        UnicodeError,
        ImportError,
        subprocess.SubprocessError,
    ) as error:
        parser.exit(1, f"originals verification failed: {error}\n")
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
