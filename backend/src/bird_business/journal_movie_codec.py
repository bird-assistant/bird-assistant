"""Render only prepared page rasters and local clip files; never fetch a URL or load a font."""

from __future__ import annotations

import json
import math
import sqlite3
import struct
import subprocess
import time
from collections.abc import Callable
from contextlib import closing, suppress
from pathlib import Path

from bird_business import book_storage as books
from bird_business.post_clips import binary

MAX_SECONDS = 120
MAX_OUTPUT = 32 * 1024 * 1024
FPS = 24


class MovieInvalid(ValueError):
    pass


class MovieCancelled(Exception):
    pass


def number(value, lower, upper):
    if type(value) not in (float, int) or not math.isfinite(value) or not lower <= value <= upper:
        raise MovieInvalid("invalid numeric range")
    return value


def dimensions(document):
    width, height = number(document.get("width"), 2, 4000), number(document.get("height"), 2, 6000)
    ratio = {"3:4": 0.75, "1:1": 1.0, "4:3": 4 / 3}.get(document.get("ratio"))
    if ratio is None or abs(width / height - ratio) > 0.01:
        raise MovieInvalid("unsupported page ratio")
    scale = min(1, 720 / max(width, height))
    return max(2, round(width * scale / 2) * 2), max(2, round(height * scale / 2) * 2)


def timeline(document, minimum=5):
    """A film deliberately starts this page's clips together; soundtrack spans the book."""
    width, height = dimensions(document)
    pages = document.get("pages")
    if document.get("version") != 2 or not isinstance(pages, list) or not 1 <= len(pages) <= 8:
        raise MovieInvalid("one to eight prepared pages required")
    if len({p.get("id") for p in pages}) != len(pages):
        raise MovieInvalid("duplicate pages")
    minimum = number(minimum, 5, 15)
    playback = document.get("playback") or {}
    music = playback.get("soundtrack")
    key = (music["pageId"], music["elementId"]) if music else None
    scenes, soundtrack, count, start = [], None, 0, 0.0
    for page in pages:
        if not isinstance(page.get("id"), str) or not isinstance(page.get("backgroundImage"), dict):
            raise MovieInvalid("prepared raster missing")
        clips, span, videos, audios, overlay = [], minimum, 0, 0, None
        for item in page.get("elements", []):
            if item.get("type") == "photo":
                if (
                    overlay
                    or item is not page["elements"][-1]
                    or any(
                        item.get(field) != expected
                        for field, expected in {
                            "x": 0,
                            "y": 0,
                            "w": document["width"],
                            "h": document["height"],
                            "rotation": 0,
                        }.items()
                    )
                ):
                    raise MovieInvalid("one full-page top raster required")
                overlay = item["src"]
                continue
            if item.get("type") not in {"audio", "video"}:
                raise MovieInvalid("only prepared rasters and clips accepted")
            count += 1
            c = item["media"]
            duration = number(c["duration"], 0.25, 60 if item["type"] == "video" else 300)
            first, last = number(c["start"], 0, duration), number(c["end"], 0, duration + 0.05)
            if last - first < 0.25 or type(c["muted"]) is not bool or type(c["loop"]) is not bool:
                raise MovieInvalid("invalid clip interval")
            clip = {
                "kind": item["type"],
                "source": item["src"],
                "start": first,
                "span": last - first,
                "loop": c["loop"],
                "muted": c["muted"],
            }
            if (page["id"], item["id"]) == key:
                if item["type"] != "audio":
                    raise MovieInvalid("soundtrack is not audio")
                soundtrack = {**clip, "volume": number(music["volume"], 0, 1), "loop": music["loop"]}
                continue
            if item["type"] == "video":
                videos += 1
                clip.update(
                    x=number(item["x"], 0, document["width"]),
                    y=number(item["y"], 0, document["height"]),
                    w=number(item["w"], 1, document["width"]),
                    h=number(item["h"], 1, document["height"]),
                    rotation=number(item.get("rotation", 0), -3600, 3600),
                    opacity=number(item.get("opacity", 1), 0, 1),
                )
                if (
                    clip["x"] + clip["w"] > document["width"] + 0.1
                    or clip["y"] + clip["h"] > document["height"] + 0.1
                ):
                    raise MovieInvalid("video outside page")
            elif not c["muted"]:
                audios += 1
            if item["type"] == "video" or not c["muted"]:
                span = max(span, clip["span"])
            clips.append(clip)
        if videos > 1 or audios + bool(music and music["volume"] > 0) > 3:
            raise MovieInvalid("per-page playback limit")
        if overlay and videos != 1:
            raise MovieInvalid("top raster requires a video")
        span = math.ceil(span * FPS - 1e-6) / FPS
        scenes.append(
            {
                "raster": page["backgroundImage"]["src"],
                "overlay": overlay,
                "clips": clips,
                "start": start,
                "duration": span,
            }
        )
        start += span
    if start > MAX_SECONDS or count > 12 or music and soundtrack is None:
        raise MovieInvalid("timeline limit")
    return {
        "width": width,
        "height": height,
        "scaleX": width / document["width"],
        "scaleY": height / document["height"],
        "duration": start,
        "scenes": scenes,
        "music": soundtrack,
    }


def extract_input(database: Path, book: str, target: Path, guard: Callable[[], None]):
    with closing(sqlite3.connect(str(database), timeout=10)) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA query_only=ON")
        db.execute("BEGIN")
        row = db.execute("SELECT * FROM journal_books WHERE id=? AND state='ready'", (book,)).fetchone()
        if not row or not row["reference"].startswith("movie-input-") or not books.movie_input(db, book):
            raise MovieInvalid("input unavailable")
        reader = books.Reader(db, book, row["bytes"])
        if reader.read(8) != b"BIRDRO01":
            raise MovieInvalid("input header")
        length = reader.u32()
        if not 1 <= length <= 1024 * 1024:
            raise MovieInvalid("input metadata size")
        raw = reader.read(length)
        if reader.u32() != books.checksum(raw):
            raise MovieInvalid("input metadata checksum")
        manifest = json.loads(
            raw, object_pairs_hook=books.strict_object, parse_constant=books.invalid_constant
        )
        sources = {}
        for index, media in enumerate(manifest["media"]):
            guard()
            extension = media["extension"]
            if extension not in {".png", ".mp4", ".mov", ".mp3", ".m4a", ".aac", ".wav", ".ogg"}:
                raise MovieInvalid("input format")
            path = target / ("asset-" + str(index) + extension)
            remaining, checksum = media["size"], 2166136261
            with path.open("wb") as file:
                while remaining:
                    guard()
                    part = reader.read(min(remaining, books.CHUNK))
                    remaining -= len(part)
                    checksum = books.checksum(part, checksum)
                    file.write(part)
            if reader.u32() != checksum:
                raise MovieInvalid("input media checksum")
            sources["bird-readonly:" + media["id"]] = path
        if reader.position != row["bytes"]:
            raise MovieInvalid("input trailing bytes")
    return manifest["document"], sources


def process(args, directory: Path, guard, progress=None, duration=1):
    """No shell, no network protocols, bounded logs and a cancellable child process."""
    log = directory / "encoder-error.log"
    receipt = directory / "encoder-progress.txt"
    receipt.unlink(missing_ok=True)
    command = args[:-1] + (["-progress", str(receipt), "-nostats"] if progress else []) + args[-1:]
    with log.open("wb") as errors:
        child = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=errors)
        try:
            while child.poll() is None:
                guard()
                if log.stat().st_size > 128 * 1024:
                    raise MovieInvalid("encoder log bound")
                if receipt.exists():
                    size = receipt.stat().st_size
                    if size > 1024 * 1024:
                        raise MovieInvalid("encoder progress bound")
                    with receipt.open("rb") as value:
                        value.seek(max(0, size - 2048))
                        for line in value.read(2048).decode("ascii", errors="ignore").splitlines():
                            if line.startswith("out_time_us="):
                                with suppress(ValueError):
                                    progress(min(0.99, max(0, int(line[12:]) / 1_000_000 / duration)))
                if sum(p.stat().st_size for p in directory.iterdir() if p.is_file()) > 256 * 1024 * 1024:
                    raise MovieInvalid("working storage bound")
                time.sleep(0.1)
            guard()
            if child.returncode:
                raise MovieInvalid("encoder refused input")
        finally:
            if child.poll() is None:
                with suppress(ProcessLookupError):
                    child.kill()
                child.wait(timeout=5)


def movie_probe(settings, source, directory, guard):
    result = directory / "probe.json"
    process(
        [
            binary(settings, "ffprobe"),
            "-v",
            "error",
            "-max_alloc",
            "67108864",
            "-protocol_whitelist",
            "file",
            "-format_whitelist",
            "mov,mp3,wav,aac,ogg",
            "-show_entries",
            "format=duration:stream=codec_name,codec_type,width,height:stream_disposition=attached_pic",
            "-of",
            "json",
            "-i",
            str(source),
            "-o",
            str(result),
        ],
        directory,
        guard,
    )
    if result.stat().st_size > 128 * 1024:
        raise MovieInvalid("probe bound")
    value = json.loads(result.read_bytes())
    duration = number(float(value["format"]["duration"]), 0.25, 300.1)
    streams = value["streams"]
    if not isinstance(streams, list) or len(streams) > 8:
        raise MovieInvalid("stream bound")
    for stream in streams:
        if stream.get("codec_type") == "video":
            w, h = number(stream.get("width"), 1, 4096), number(stream.get("height"), 1, 4096)
            if w * h > 9_000_000:
                raise MovieInvalid("source picture too large")
    return duration, streams


def render_movie(settings, document, sources, directory: Path, guard, progress, minimum=5):
    plan = timeline(document, minimum)
    encoder = binary(settings, "ffmpeg")
    common = [
        encoder,
        "-nostdin",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-max_alloc",
        "67108864",
        "-threads",
        "1",
    ]
    rasters = [scene["raster"] for scene in plan["scenes"]] + [
        scene["overlay"] for scene in plan["scenes"] if scene["overlay"]
    ]
    for raster in rasters:
        source = sources.get(raster)
        if not source or source.suffix != ".png" or source.stat().st_size > 2 * 1024 * 1024:
            raise MovieInvalid("page raster missing")
        with source.open("rb") as png:
            header = png.read(24)
        if (
            header[:8] != b"\x89PNG\r\n\x1a\n"
            or header[12:16] != b"IHDR"
            or len(header) != 24
            or struct.unpack(">II", header[16:24]) != (plan["width"], plan["height"])
        ):
            raise MovieInvalid("page raster dimensions")
    tracks = [clip for scene in plan["scenes"] for clip in scene["clips"]] + (
        [plan["music"]] if plan["music"] else []
    )
    for clip in tracks:
        guard()
        source = sources.get(clip["source"])
        if not source:
            raise MovieInvalid("clip missing")
        duration, streams = movie_probe(settings, source, directory, guard)
        # Some phone pickers report the full video duration as rounded seconds.
        # Only reconcile an untrimmed, whole-second end within that rounding error.
        end = clip["start"] + clip["span"]
        if duration + 0.1 < end:
            if (
                clip["kind"] == "video"
                and not clip["start"]
                and float(end).is_integer()
                and end - duration <= 0.5
                and not clip["loop"]
            ):
                clip["span"] = duration
            else:
                raise MovieInvalid("clip outside actual duration")
        clip["hasAudio"] = any(
            s.get("codec_type") == "audio" and not s.get("disposition", {}).get("attached_pic")
            for s in streams
        )
        if clip["kind"] == "video" and not any(
            s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")
            for s in streams
        ):
            raise MovieInvalid("video stream missing")
        if clip["kind"] == "audio" and not clip["hasAudio"]:
            raise MovieInvalid("audio stream missing")
    args, filters, index = common + ["-filter_complex_threads", "1"], [], 0

    def add(path, options=()):
        nonlocal index
        args.extend([*options, "-protocol_whitelist", "file", "-threads", "1", "-i", str(path)])
        index += 1
        return index - 1

    def input_clip(clip, video=False):
        source = sources[clip["source"]]
        if not clip["loop"]:
            return add(source, ["-ss", str(clip["start"]), "-t", str(clip["span"])])
        # Loop the exact trimmed interval on disk, not the untrimmed source or a giant frame buffer.
        path = directory / ("trim-" + str(index) + (".mp4" if video else ".wav"))
        trim = common + [
            "-ss",
            str(clip["start"]),
            "-t",
            str(clip["span"]),
            "-protocol_whitelist",
            "file",
            "-i",
            str(source),
        ]
        trim += (
            [
                "-an",
                "-vf",
                "scale=w='min(720,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "20",
                "-threads",
                "1",
            ]
            if video
            else ["-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le"]
        )
        process(trim + [str(path)], directory, guard)
        return add(path, ["-stream_loop", "-1"])

    scene_names, audio_names = [], []
    for position, scene in enumerate(plan["scenes"]):
        frame = add(sources[scene["raster"]], ["-loop", "1", "-framerate", str(FPS)])
        base = "page" + str(position)
        filters.append(
            f"[{frame}:v]scale={plan['width']}:{plan['height']},setsar=1,trim=duration={scene['duration']},setpts=PTS-STARTPTS[{base}]"
        )
        for clip in scene["clips"]:
            if clip["kind"] == "video":
                video = input_clip(clip, True)
                w, h = max(2, round(clip["w"] * plan["scaleX"])), max(2, round(clip["h"] * plan["scaleY"]))
                angle = math.radians(clip["rotation"] % 360)
                name = "visual" + str(video)
                filters.append(
                    f"[{video}:v]setpts=PTS-STARTPTS,scale={w}:{h}:force_original_aspect_ratio=decrease,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,format=rgba,colorchannelmixer=aa={clip['opacity']},rotate={angle}:ow=rotw({angle}):oh=roth({angle}):c=none,tpad=stop_mode=clone:stop_duration={scene['duration']},trim=duration={scene['duration']}[{name}]"
                )
                next_base = base + "v"
                x, y = clip["x"] * plan["scaleX"], clip["y"] * plan["scaleY"]
                filters.append(
                    f"[{base}][{name}]overlay=x='{x}+({w}-overlay_w)/2':y='{y}+({h}-overlay_h)/2':shortest=1[{next_base}]"
                )
                base = next_base
            if not clip["muted"] and clip["hasAudio"]:
                audio = input_clip(clip)
                name = "audio" + str(audio)
                interval = min(scene["duration"], clip["span"]) if not clip["loop"] else scene["duration"]
                filters.append(
                    f"[{audio}:a]atrim=duration={interval},asetpts=PTS-STARTPTS,"
                    f"aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,"
                    f"adelay={round(scene['start'] * 1000)}:all=1[{name}]"
                )
                audio_names.append(name)
        if scene["overlay"]:
            top = add(sources[scene["overlay"]], ["-loop", "1", "-framerate", str(FPS)])
            decorated = base + "top"
            filters.append(
                f"[{top}:v]format=rgba,trim=duration={scene['duration']},setpts=PTS-STARTPTS[top{top}]"
            )
            filters.append(f"[{base}][top{top}]overlay=0:0:shortest=1[{decorated}]")
            base = decorated
        name = "scene" + str(position)
        filters.append(f"[{base}]fps={FPS},format=yuv420p[{name}]")
        scene_names.append(name)
    filters.append(
        "".join("[" + name + "]" for name in scene_names) + f"concat=n={len(scene_names)}:v=1:a=0[film]"
    )
    music = plan["music"]
    if music and not music["muted"] and music["volume"] > 0:
        audio = input_clip(music)
        filters.append(
            f"[{audio}:a]atrim=duration={plan['duration']},asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume={music['volume']}[music]"
        )
        audio_names.append("music")
    if audio_names:
        filters.append(
            "".join("[" + name + "]" for name in audio_names)
            + f"amix=inputs={len(audio_names)}:duration=longest:normalize=0:dropout_transition=0,"
            f"alimiter=limit=0.95:level=0:latency=1,apad,atrim=duration={plan['duration']}[sound]"
        )
    else:
        filters.append(f"anullsrc=r=48000:cl=stereo,atrim=duration={plan['duration']}[sound]")
    output = directory / "journal.mp4"
    args += [
        "-filter_complex",
        ";".join(filters),
        "-map",
        "[film]",
        "-map",
        "[sound]",
        "-t",
        str(plan["duration"]),
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "21",
        "-profile:v",
        "main",
        "-level",
        "3.1",
        "-maxrate",
        "1800k",
        "-bufsize",
        "3600k",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        "-map_metadata",
        "-1",
        "-threads",
        "1",
        str(output),
    ]
    process(args, directory, guard, progress, plan["duration"])
    if not 1 <= output.stat().st_size <= MAX_OUTPUT:
        raise MovieInvalid("output size")
    duration, streams = movie_probe(settings, output, directory, guard)
    if (
        abs(duration - plan["duration"]) > 0.25
        or not any(
            s.get("codec_type") == "video"
            and s.get("codec_name") == "h264"
            and s.get("width") == plan["width"]
            and s.get("height") == plan["height"]
            for s in streams
        )
        or not any(s.get("codec_type") == "audio" and s.get("codec_name") == "aac" for s in streams)
    ):
        raise MovieInvalid("output validation")
    return output, plan
