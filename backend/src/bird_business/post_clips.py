"""Bounded, normalized discussion clips. Public copies require publication approval."""

import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path
from threading import BoundedSemaphore
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response, UploadFile

from bird_business.community import DB, ROOT, Member, limited, reviewer
from bird_business.community_store import blocked, encode, missing, now, one, uid
from bird_common.errors import ServiceError

router = APIRouter(tags=["discussion-clips"])
MAX_INPUT = 16 * 1024 * 1024
MAX_OUTPUT = 8 * 1024 * 1024
OWNER_BYTES = 64 * 1024 * 1024
DURATION = {"audio": 60, "video": 10}
slots = BoundedSemaphore(2)


def error(code="CLIP_INVALID", message="音视频未通过校验，本机原件仍保留。", status=422):
    return ServiceError(code, message, status)


def binary(settings, name):
    configured = getattr(settings, "post_clips_" + name).strip()
    value = configured or shutil.which(name)
    return str(value) if value and Path(value).is_file() and os.access(value, os.X_OK) else None


@lru_cache(maxsize=8)
def encoders_available(path, modified):
    try:
        result = subprocess.run(
            [path, "-hide_banner", "-encoders"],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            timeout=5,
            check=False,
        )
        output = result.stdout.decode("utf-8", errors="replace")
        return result.returncode == 0 and all(
            re.search(r"\b" + name + r"\b", output) for name in ["aac", "libx264", "mjpeg"]
        )
    except (OSError, subprocess.TimeoutExpired):
        return False


def enabled(settings):
    if not settings.post_clips_enabled:
        return False
    encoder, inspector = binary(settings, "ffmpeg"), binary(settings, "ffprobe")
    if not encoder or not inspector:
        return False
    try:
        return encoders_available(encoder, Path(encoder).stat().st_mtime_ns)
    except OSError:
        return False


@router.get(ROOT + "/clips/capabilities")
def capabilities(request: Request, owner: Member):
    return {
        "version": 1,
        "enabled": enabled(request.app.state.settings),
        "maxBytes": MAX_INPUT,
        "videoSeconds": 10,
        "audioSeconds": 60,
        "maxClips": 1,
        "normalizedCopies": True,
        "ownerPreview": True,
        "mixedPhotos": True,
        "maxPhotos": 9,
    }


def require_enabled(settings):
    if not enabled(settings):
        raise error("CLIP_UNAVAILABLE", "声音与视频发布尚待服务配置，当前草稿仍保留。", 503)


def run(args, timeout=30):
    try:
        result = subprocess.run(
            args, stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout, check=False
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise error("CLIP_PROCESSING", "音视频处理未完成，请保留原件后重试。", 503) from exc
    if result.returncode:
        raise error()
    return result.stdout


def probe(settings, path):
    raw = run(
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
            "format=format_name,duration:stream=codec_type,width,height,duration,avg_frame_rate:stream_disposition=attached_pic",
            "-of",
            "json",
            str(path),
        ],
        15,
    )
    try:
        if len(raw) > 128 * 1024:
            raise ValueError("probe size")
        value = json.loads(raw)
        duration = float(value["format"]["duration"])
        streams = value["streams"]
        if (
            not math.isfinite(duration)
            or duration < 0.25
            or not isinstance(streams, list)
            or len(streams) > 8
        ):
            raise ValueError("probe range")
        return duration, streams
    except (ValueError, KeyError, TypeError) as exc:
        raise error() from exc


def normalize(settings, data, kind):
    # Only self-contained media containers, never a playlist or external URL supplied by a client.
    mp4 = data[4:8] == b"ftyp"
    audio = (
        data[:3] == b"ID3"
        or data[:4] == b"OggS"
        or data[:4] == b"RIFF"
        and data[8:12] == b"WAVE"
        or len(data) > 3
        and data[0] == 255
        and data[1] & 224 == 224
    )
    if not mp4 and (kind == "video" or not audio):
        raise error()
    with tempfile.TemporaryDirectory(prefix="bird-post-clip-") as folder:
        source = Path(folder) / "input.bin"
        source.write_bytes(data)
        duration, streams = probe(settings, source)
        videos = [
            s
            for s in streams
            if s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")
        ]
        audios = [s for s in streams if s.get("codec_type") == "audio"]
        if (
            duration > DURATION[kind] + 0.05
            or (kind == "video" and len(videos) != 1)
            or (kind == "audio" and (videos or not audios))
        ):
            raise error("CLIP_LIMIT", "视频最长 10 秒，音频最长 60 秒；请先裁剪后重新选择。")
        if kind == "video":
            v = videos[0]
            if not 0 < v.get("width", 0) * v.get("height", 0) <= 3840 * 2160:
                raise error("CLIP_LIMIT", "请选择 4K 以内的视频。")
        target = Path(folder) / ("copy.mp4" if kind == "video" else "copy.m4a")
        args = [
            binary(settings, "ffmpeg"),
            "-v",
            "error",
            "-nostdin",
            "-y",
            "-max_alloc",
            "67108864",
            "-threads",
            "2",
            "-protocol_whitelist",
            "file",
            "-format_whitelist",
            "mov,mp3,wav,aac,ogg",
            "-xerror",
            "-i",
            str(source),
            "-t",
            str(DURATION[kind] + 0.25),
            "-map_metadata",
            "-1",
            "-map_metadata:s",
            "-1",
            "-map_chapters",
            "-1",
            "-sn",
            "-dn",
            "-threads",
            "2",
            "-filter_threads",
            "1",
        ]
        if kind == "video":
            args += [
                "-map",
                "0:v:0",
                "-map",
                "0:a:0?",
                "-vf",
                "scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1",
                "-r",
                "30",
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "24",
                "-maxrate",
                "1600k",
                "-bufsize",
                "3200k",
                "-pix_fmt",
                "yuv420p",
            ]
        else:
            args += ["-map", "0:a:0", "-vn"]
        args += [
            "-c:a",
            "aac",
            "-b:a",
            "96k",
            "-ac",
            "1",
            "-ar",
            "44100",
            "-movflags",
            "+faststart",
            "-fs",
            str(MAX_OUTPUT + 1024),
            str(target),
        ]
        run(args, 60)
        output = target.read_bytes()
        checked, checked_streams = probe(settings, target)
        if len(output) > MAX_OUTPUT or checked > DURATION[kind] + 0.05 or abs(checked - duration) > 0.5:
            raise error("CLIP_LIMIT", "片段无法完整处理，请裁剪或换用受支持的文件。")
        poster = b""
        width = height = 0
        if kind == "video":
            video = next(s for s in checked_streams if s["codec_type"] == "video")
            width, height = video["width"], video["height"]
            image = Path(folder) / "cover.jpg"
            run(
                [
                    binary(settings, "ffmpeg"),
                    "-v",
                    "error",
                    "-nostdin",
                    "-y",
                    "-protocol_whitelist",
                    "file",
                    "-i",
                    str(target),
                    "-frames:v",
                    "1",
                    "-threads",
                    "2",
                    "-vf",
                    "scale=640:640:force_original_aspect_ratio=decrease",
                    "-map_metadata",
                    "-1",
                    str(image),
                ],
                15,
            )
            poster = image.read_bytes()
            if len(poster) > 512 * 1024:
                raise error()
        return (
            output,
            poster,
            {
                "kind": kind,
                "duration": round(checked, 3),
                "bytes": len(output),
                "width": width,
                "height": height,
                "sha256": hashlib.sha256(output).hexdigest(),
            },
        )


@router.post(ROOT + "/clips/{kind}", status_code=201)
def upload(kind: Literal["audio", "video"], file: UploadFile, request: Request, database: DB, owner: Member):
    from bird_business.media_studio_store import guard_upload

    guard_upload(request, owner)
    settings = request.app.state.settings
    require_enabled(settings)
    if file.size and file.size > MAX_INPUT:
        raise error("CLIP_LIMIT", "请选择 16 MiB 以内的音视频文件。", 413)
    data = file.file.read(MAX_INPUT + 1)
    if not 16 <= len(data) <= MAX_INPUT:
        raise error("CLIP_LIMIT", "请选择 16 MiB 以内的完整文件。", 413)
    digest = hashlib.sha256(data).hexdigest()
    with database.transaction() as db:
        one(db, "SELECT member FROM profiles WHERE member=?", owner)
        old = db.execute(
            "SELECT id,metadata FROM forum_clips WHERE owner=? AND source_sha=? AND kind=?",
            (owner, digest, kind),
        ).fetchone()
        if old:
            return {"id": old["id"], **json.loads(old["metadata"])}
        limited(db, "forum_clips", "owner", owner, 10)
    if not slots.acquire(blocking=False):
        raise error("CLIP_BUSY", "音视频处理正忙，请稍后重试。", 429)
    try:
        output, poster, metadata = normalize(settings, data, kind)
    finally:
        slots.release()
    with database.transaction() as db:
        old = db.execute(
            "SELECT id,metadata FROM forum_clips WHERE owner=? AND source_sha=? AND kind=?",
            (owner, digest, kind),
        ).fetchone()
        if old:
            return {"id": old["id"], **json.loads(old["metadata"])}
        total = db.execute(
            "SELECT coalesce(sum(length(data)+coalesce(length(poster),0)),0) FROM forum_clips WHERE owner=?",
            (owner,),
        ).fetchone()[0]
        if total + len(output) + len(poster) > OWNER_BYTES:
            raise error("CLIP_QUOTA", "在线媒体空间已满，请先整理自己的媒体帖子。", 409)
        limited(db, "forum_clips", "owner", owner, 10)
        key = uid("clip")
        db.execute(
            "INSERT INTO forum_clips VALUES(?,?,?,?,?,?,?,?)",
            (key, owner, kind, digest, output, poster, encode(metadata), now()),
        )
    return {"id": key, **metadata}


def bind(db, key, owner):
    row = one(db, "SELECT metadata,data FROM forum_clips WHERE id=? AND owner=?", key, owner)
    metadata = json.loads(row["metadata"])
    if len(row["data"]) != metadata["bytes"] or hashlib.sha256(row["data"]).hexdigest() != metadata["sha256"]:
        raise error("CLIP_CHANGED", "媒体副本校验失败，请重新准备。", 409)
    return {"id": key, **metadata}


def recheck(db, value, owner):
    if bind(db, value.get("id"), owner) != value:
        raise error("CLIP_CHANGED", "媒体版本已变化，请重新预览。", 409)


def public_metadata(value, post):
    return {
        **{k: value[k] for k in ["kind", "duration", "bytes", "width", "height"]},
        "path": ROOT + "/publications/" + post + "/clip",
        "poster": ROOT + "/publications/" + post + "/clip/poster" if value["kind"] == "video" else "",
    }


def reply(row, value, request):
    data = row["poster"] if value == "poster" else row["data"]
    if not data:
        raise missing()
    metadata = json.loads(row["metadata"])
    if value != "poster" and hashlib.sha256(data).hexdigest() != metadata["sha256"]:
        raise error("CLIP_CHANGED", "媒体副本校验失败，请稍后重试。", 409)
    media = "image/jpeg" if value == "poster" else "video/mp4" if row["kind"] == "video" else "audio/mp4"
    headers = {
        "Cache-Control": "private, no-store",
        "Vary": "Authorization",
        "X-Content-Type-Options": "nosniff",
        "Accept-Ranges": "bytes",
    }
    length = len(data)
    requested = request.headers.get("range") if value != "poster" else None
    if requested:
        match = re.fullmatch(r"bytes=(\d{0,18})-(\d{0,18})", requested)
        if not match or not any(match.groups()):
            return Response(status_code=416, headers={**headers, "Content-Range": f"bytes */{length}"})
        first, last = match.groups()
        start = int(first) if first else max(0, length - int(last))
        end = min(length - 1, int(last)) if first and last else length - 1
        if start > end or start >= length:
            return Response(status_code=416, headers={**headers, "Content-Range": f"bytes */{length}"})
        return Response(
            data[start : end + 1],
            206,
            headers={**headers, "Content-Range": f"bytes {start}-{end}/{length}"},
            media_type=media,
        )
    return Response(data, headers=headers, media_type=media)


def publication_clip(db, post, owner, staff=False):
    row = one(db, "SELECT * FROM publications WHERE id=? AND channel='post'", post)
    if staff:
        if row["status"] not in {"pending", "approved"}:
            raise missing()
    elif row["status"] != "approved" or blocked(db, owner, row["owner"]):
        raise missing()
    value = json.loads(row["display"]).get("clip")
    if not value:
        raise missing()
    recheck(db, value, row["owner"])
    return one(db, "SELECT * FROM forum_clips WHERE id=? AND owner=?", value["id"], row["owner"])


@router.get(ROOT + "/publications/{post}/clip")
@router.get(ROOT + "/publications/{post}/clip/{part}")
def read(post: str, request: Request, database: DB, owner: Member, part: Literal["poster"] | None = None):
    with database.transaction() as db:
        return reply(publication_clip(db, post, owner), part, request)


@router.get(ROOT + "/moderation/{post}/clip")
@router.get(ROOT + "/moderation/{post}/clip/{part}")
def review(
    post: str,
    request: Request,
    database: DB,
    staff: Annotated[str, Depends(reviewer)],
    part: Literal["poster"] | None = None,
):
    with database.transaction() as db:
        return reply(publication_clip(db, post, staff, True), part, request)


@router.get(ROOT + "/clips/{key}/metadata")
def owner_metadata(key: str, database: DB, owner: Member, response: Response):
    with database.transaction() as db:
        row = one(db, "SELECT metadata FROM forum_clips WHERE id=? AND owner=?", key, owner)
        response.headers.update({"Cache-Control": "private, no-store", "Vary": "Authorization"})
        return {
            "id": key,
            **json.loads(row["metadata"]),
            "path": ROOT + "/clips/" + key + "/media",
        }


@router.get(ROOT + "/clips/{key}/media")
def owner_media(key: str, request: Request, database: DB, owner: Member):
    with database.transaction() as db:
        row = one(db, "SELECT * FROM forum_clips WHERE id=? AND owner=?", key, owner)
        return reply(row, None, request)


def in_use(db, key, owner):
    from bird_business.media_studio_store import clip_in_use

    if clip_in_use(db, key, owner):
        return True
    if db.execute(
        "SELECT 1 FROM publications WHERE owner=? AND status IN ('pending','approved') "
        "AND json_extract(display,'$.clip.id')=? LIMIT 1",
        (owner, key),
    ).fetchone():
        return True
    from datetime import UTC, datetime, timedelta

    cutoff = (datetime.now(UTC) - timedelta(minutes=30)).isoformat()
    return bool(
        db.execute(
            "SELECT 1 FROM previews p WHERE owner=? AND created>=? "
            "AND json_extract(payload,'$.post.clip.id')=? "
            "AND NOT EXISTS(SELECT 1 FROM publications WHERE preview=p.id) LIMIT 1",
            (owner, cutoff, key),
        ).fetchone()
    )


@router.get(ROOT + "/clips/owned")
def owned(database: DB, owner: Member, offset: int = 0):
    if not 0 <= offset <= 1000:
        raise error("CLIP_LIMIT", "媒体列表页码无效。")
    with database.transaction() as db:
        rows = db.execute(
            "SELECT id,metadata,created FROM forum_clips WHERE owner=? "
            "ORDER BY created DESC,id DESC LIMIT 21 OFFSET ?",
            (owner, offset),
        ).fetchall()
        return {
            "items": [
                {
                    "id": row["id"],
                    **{k: v for k, v in json.loads(row["metadata"]).items() if k != "sha256"},
                    "created": row["created"],
                    "canDelete": not in_use(db, row["id"], owner),
                }
                for row in rows[:20]
            ],
            "more": len(rows) > 20,
        }


@router.delete(ROOT + "/clips/{key}")
def remove(key: str, database: DB, owner: Member):
    with database.transaction() as db:
        one(db, "SELECT id FROM forum_clips WHERE id=? AND owner=?", key, owner)
        if in_use(db, key, owner):
            raise error("CLIP_IN_USE", "该副本仍被待审／公开帖子或有效预览使用，请先处理帖子。", 409)
        db.execute("DELETE FROM forum_clips WHERE id=? AND owner=?", (key, owner))
    return {"removed": True}
