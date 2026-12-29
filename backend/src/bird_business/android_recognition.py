"""Paired Android devices can submit one explicitly selected image or WAV, never a URL."""

import asyncio
import json
import re
import struct
import uuid
from contextlib import closing
from http.client import HTTPConnection, HTTPException
from threading import Lock
from typing import Literal

from fastapi import APIRouter, Request, Response

from bird_business.android_link import device_key
from bird_common.errors import ServiceError
from bird_common.evidence import bind_bytes, capabilities, validate_selection

router = APIRouter(prefix="/api/v1/community/android/recognition")
Kind = Literal["photo", "audio"]
MAX_BYTES = 6 * 1024 * 1024
PROVIDERS = {
    "audio": (8220, "/api/v1/audio/analyses", "audio/wav", "audio", "selected.wav"),
    "photo": (8210, "/api/v1/vision/analyses", "image/jpeg", "image", "selected.jpg"),
}


def provider(kind, token, binding=None, data=None):
    port, path, mime, field, filename = PROVIDERS[kind]
    headers = {"Authorization": "Bearer " + token}
    body = None
    if binding:
        boundary = uuid.uuid4().hex
        parts = [
            f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
            for k, v in binding.model_dump(exclude={"version"}).items()
        ]
        parts.extend(
            (
                (
                    f"--{boundary}\r\n"
                    f'Content-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
                    f"Content-Type: {mime}\r\n\r\n"
                ).encode(),
                data,
                f"\r\n--{boundary}--\r\n".encode(),
            )
        )
        body = b"".join(parts)
        headers["Content-Type"] = "multipart/form-data; boundary=" + boundary
    try:
        with closing(HTTPConnection("127.0.0.1", port, timeout=35 if binding else 2)) as conn:
            conn.request("POST" if binding else "GET", path, body, headers)
            response = conn.getresponse()
            if response.status != 200:
                status = response.status if response.status in (408, 413, 415, 422, 429, 503, 504) else 502
                raise ServiceError("INFERENCE_FAILED", "recognition service rejected request", status)
            result = json.loads(response.read(1024 * 1024))
            if not isinstance(result, dict):
                raise ValueError
            return result
    except (HTTPException, OSError, ValueError) as exc:
        raise ServiceError("INFERENCE_UNAVAILABLE", "recognition service unavailable", 503) from exc


def check_caps(kind, auth, principal):
    result = provider(kind, auth.inference_token(principal))
    expected = capabilities(principal.subject, kind, MAX_BYTES)
    if not isinstance(result.get("maxBytes"), int) or result["maxBytes"] < 1:
        raise ServiceError("INFERENCE_PROTOCOL", "invalid capability", 502)
    expected["maxBytes"] = min(MAX_BYTES, result["maxBytes"])
    for key in ("kind", "version", "principal_sha256", "binding"):
        if expected[key] != result.get(key):
            raise ServiceError("INFERENCE_PROTOCOL", "invalid capability", 502)
    expected["ready"] = result.get("ready") is True
    return expected


class Recognition:
    """Per-worker admission control and anonymous counters. No media or account logs."""

    def __init__(self):
        self.lock = Lock()
        self.active = set()
        self.stats = {k: dict(completed=0, failed=0, lastStatus=0) for k in PROVIDERS}

    def start(self, subject):
        with self.lock:
            if subject in self.active or len(self.active) >= 3:
                raise ServiceError("RECOGNITION_BUSY", "recognition busy", 429)
            self.active.add(subject)

    def finish(self, subject, kind, status):
        with self.lock:
            self.active.discard(subject)
            self.stats[kind]["completed" if status in (200, 202) else "failed"] += 1
            self.stats[kind]["lastStatus"] = status

    def overview(self, state):
        enabled = (
            state.settings.android_link
            and state.settings.android_recognition
            and not state.settings.allow_anonymous
        )
        result = dict(enabled=enabled)
        with self.lock:
            for kind in PROVIDERS:
                result[kind] = dict(self.stats[kind], ready=False)
        if enabled:
            for kind in PROVIDERS:
                try:
                    principal = state.auth._verify(state.auth.issue("android-readiness"))
                    result[kind]["ready"] = check_caps(kind, state.auth, principal)["ready"]
                except ServiceError:
                    pass
        return result


def paired(request, response):
    response.headers.update({"Cache-Control": "private,no-store", "Vary": "Authorization"})
    device_key(request)
    principal = request.app.state.auth.verify_request(request)
    if not request.app.state.settings.android_recognition:
        raise ServiceError("RECOGNITION_DISABLED", "recognition disabled", 503)
    return principal


def _vision_proxy(
    port: int,
    method: str,
    path: str,
    token: str | None = None,
    body: bytes | None = None,
    content_type: str | None = None,
    timeout: float = 15,
):
    headers: dict[str, str] = {}
    if token:
        headers["Authorization"] = "Bearer " + token
    if content_type:
        headers["Content-Type"] = content_type
    try:
        with closing(HTTPConnection("127.0.0.1", port, timeout=timeout)) as conn:
            conn.request(method, path, body, headers)
            resp = conn.getresponse()
            raw = resp.read(1024 * 1024)
            if resp.status == 204:
                return 204, None
            payload = json.loads(raw) if raw else {}
            if resp.status >= 400:
                status = resp.status if resp.status in (400, 404, 408, 413, 415, 422, 429, 503, 504) else 502
                msg = (payload.get("error") or {}).get("message") if isinstance(payload, dict) else None
                raise ServiceError(
                    "VISION_UPSTREAM_FAILED",
                    msg or "cloud realtime vision rejected request",
                    status,
                )
            return resp.status, payload
    except ServiceError:
        raise
    except (HTTPException, OSError, ValueError) as exc:
        raise ServiceError("VISION_UPSTREAM_UNAVAILABLE", "cloud realtime vision unavailable", 503) from exc


@router.get("/realtime")
def realtime_status(request: Request, response: Response):
    paired(request, response)
    port = request.app.state.settings.vision_upstream_port
    try:
        _, payload = _vision_proxy(port, "GET", "/readyz", timeout=2.5)
        models = payload.get("models", []) if isinstance(payload, dict) else []
        return {
            "frame_result_v1": any(
                isinstance(model, dict)
                and model.get("name") == "inference-runtime"
                and (model.get("details") or {}).get("frame_result_v1") is True
                for model in models
            ),
            "ready": isinstance(payload, dict) and payload.get("status") == "ready",
            "status": payload.get("status", "unknown") if isinstance(payload, dict) else "unknown",
            "models": models,
        }
    except ServiceError:
        return {"ready": False, "status": "unavailable", "models": []}


@router.post("/sessions", status_code=201)
async def create_vision_session(request: Request, response: Response):
    state = request.app.state
    principal = paired(request, response)
    raw = await request.body()
    if len(raw) > 16384:
        raise ServiceError("INVALID_INPUT", "session body too large", 413)
    if not raw:
        raw = b"{}"
    _, payload = await asyncio.to_thread(
        _vision_proxy,
        state.settings.vision_upstream_port,
        "POST",
        "/api/v1/vision/sessions",
        state.auth.inference_token(principal),
        raw,
        "application/json",
        10.0,
    )
    return payload


@router.post("/sessions/{session_id}/frames", status_code=202)
async def upload_vision_frame(
    session_id: str,
    request: Request,
    response: Response,
    wait_for_result: bool = False,
):
    state = request.app.state
    principal = paired(request, response)
    if not re.fullmatch(r"vs_[0-9a-f]{32}", session_id):
        raise ServiceError("INVALID_SESSION", "invalid session id", 422)
    frame_id = request.headers.get("X-Frame-Id", uuid.uuid4().hex)
    if not re.fullmatch(r"[A-Za-z0-9._:-]{1,128}", frame_id):
        raise ServiceError("INVALID_FRAME", "invalid frame id", 422)
    content_type = (request.headers.get("content-type") or "").split(";", 1)[0].strip().lower()
    if content_type not in ("image/jpeg", "image/webp", "image/png"):
        raise ServiceError("SELECTION_TYPE", "unsupported frame media type", 415)
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise ServiceError("SELECTION_TOO_LARGE", "frame too large", 413)
        data.extend(chunk)
    if len(data) < 16:
        raise ServiceError("INVALID_SELECTION", "empty frame", 422)
    boundary = uuid.uuid4().hex
    ext = "jpg" if content_type == "image/jpeg" else "webp" if content_type == "image/webp" else "png"
    body = (
        (
            f'--{boundary}\r\nContent-Disposition: form-data; name="frame_id"\r\n\r\n{frame_id}\r\n'
            f'--{boundary}\r\nContent-Disposition: form-data; name="frame"; filename="frame.{ext}"\r\n'
            f"Content-Type: {content_type}\r\n\r\n"
        ).encode()
        + bytes(data)
        + f"\r\n--{boundary}--\r\n".encode()
    )
    path = f"/api/v1/vision/sessions/{session_id}/frames"
    if wait_for_result:
        path += "?wait_for_result=true"
    state.recognition.start(principal.subject)
    status = 500
    try:
        code, payload = await asyncio.to_thread(
            _vision_proxy,
            state.settings.vision_upstream_port,
            "POST",
            path,
            state.auth.inference_token(principal),
            body,
            f"multipart/form-data; boundary={boundary}",
            5.0 if wait_for_result else 15.0,
        )
        if wait_for_result and (
            code != 200
            or not isinstance(payload, dict)
            or payload.get("type") != "vision.frame.result"
            or payload.get("session_id") != session_id
            or payload.get("frame_id") != frame_id
            or not isinstance(payload.get("tracks"), list)
        ):
            raise ServiceError("INVALID_RESULT", "vision frame result unavailable", 502)
        status = response.status_code = 200 if wait_for_result else 202
        return payload
    except ServiceError as exc:
        status = exc.status_code
        raise
    finally:
        state.recognition.finish(principal.subject, "photo", status)


@router.delete("/sessions/{session_id}", status_code=204)
async def close_vision_session(session_id: str, request: Request, response: Response):
    state = request.app.state
    principal = paired(request, response)
    if not re.fullmatch(r"vs_[0-9a-f]{32}", session_id):
        raise ServiceError("INVALID_SESSION", "invalid session id", 422)
    await asyncio.to_thread(
        _vision_proxy,
        state.settings.vision_upstream_port,
        "DELETE",
        f"/api/v1/vision/sessions/{session_id}",
        state.auth.inference_token(principal),
        None,
        None,
        8.0,
    )
    return Response(status_code=204)


@router.post("/live-frame")
async def analyze_live_frame(request: Request, response: Response):
    """Single-frame synchronous GPU YOLO+BioCLIP analysis for optional online live view on Android."""
    state = request.app.state
    principal = paired(request, response)
    content_type = (request.headers.get("content-type") or "").split(";", 1)[0].strip().lower()
    if content_type not in ("image/jpeg", "image/webp", "image/png"):
        raise ServiceError("SELECTION_TYPE", "unsupported frame media type", 415)
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise ServiceError("SELECTION_TOO_LARGE", "frame too large", 413)
        data.extend(chunk)
    if len(data) < 16:
        raise ServiceError("INVALID_SELECTION", "empty frame", 422)
    state.recognition.start(principal.subject)
    status = 500
    try:
        boundary = uuid.uuid4().hex
        ext = "jpg" if content_type == "image/jpeg" else "webp" if content_type == "image/webp" else "png"
        body = (
            (
                f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="live.{ext}"\r\n'
                f"Content-Type: {content_type}\r\n\r\n"
            ).encode()
            + bytes(data)
            + f"\r\n--{boundary}--\r\n".encode()
        )
        _, payload = await asyncio.to_thread(
            _vision_proxy,
            state.settings.vision_upstream_port,
            "POST",
            "/api/v1/vision/analyses",
            state.auth.inference_token(principal),
            body,
            f"multipart/form-data; boundary={boundary}",
            20.0,
        )
        status = 200
        return payload
    except ServiceError as exc:
        status = exc.status_code
        raise
    finally:
        state.recognition.finish(principal.subject, "photo", status)


@router.get("/{kind}")
def available(kind: str, request: Request, response: Response):
    principal = paired(request, response)
    if kind not in PROVIDERS:
        raise ServiceError("FORBIDDEN", "outside Android session", 403)
    return check_caps(kind, request.app.state.auth, principal)


async def selection(request, kind):
    if request.headers.get("x-source-consent") != "selected-" + kind:
        raise ServiceError("CONSENT_REQUIRED", "confirm selection", 422)
    content_type = (request.headers.get("content-type") or "").split(";", 1)[0].strip().lower()
    if content_type != PROVIDERS[kind][2]:
        raise ServiceError("SELECTION_TYPE", "unsupported selection", 415)
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BYTES:
            raise ServiceError("SELECTION_TOO_LARGE", "selection too large", 413)
        data.extend(chunk)
    if kind == "photo" and data.startswith(b"\xff\xd8\xff"):
        return data
    if kind == "audio" and len(data) >= 44:
        # Accept the canonical mono PCM16 produced by the APK, with no other tracks or metadata.
        rate = struct.unpack_from("<I", data, 24)[0]
        size = len(data) - 44
        if (
            8000 <= rate <= 48000
            and 2 * rate <= size <= 120 * rate
            and size % 2 == 0
            and data[:44]
            == struct.pack(
                "<4sI8sIHHIIHH4sI",
                b"RIFF",
                size + 36,
                b"WAVEfmt ",
                16,
                1,
                1,
                rate,
                rate * 2,
                2,
                16,
                b"data",
                size,
            )
        ):
            return data
    raise ServiceError("INVALID_SELECTION", "invalid photo or WAV segment", 422)


def candidates(item):
    if item["state"] != "candidate":
        return []
    entries = []
    for c in item["candidates"][:3]:
        if c["score_type"] not in ("birdnet_confidence", "dongniao_confidence", "relative_similarity"):
            raise ValueError
        entries.append(
            dict(
                name=c.get("common_name_zh") or c.get("common_name_en") or c["scientific_name"],
                latin=c["scientific_name"],
                score=c["score"],
                type=c["score_type"],
                windows=c.get("confirming_windows"),
            )
        )
    return entries


def report(kind, result, binding):
    if result.get("evidence") != binding.model_dump():
        raise ServiceError("EVIDENCE_MISMATCH", "unbound recognition response", 502)
    try:
        model = result["model"]
        if (
            not model["ready"]
            or model["backend"] == "mock"
            or result["state"] not in ("candidate", "unknown")
        ):
            raise ValueError
        out = dict(
            kind=kind,
            model=model["name"],
            state=result["state"],
            evidence=result["evidence"],
            analysisId=result["analysis_id"],
            candidates=candidates(result),
        )
        if kind == "audio":
            out["durationSeconds"] = result["audio"]["duration_seconds"]
        else:
            out["subjects"] = [
                dict(box={k: s["bbox"][k] for k in ("x1", "y1", "x2", "y2")}, candidates=candidates(s))
                for s in (result.get("subjects") or [])[:32]
            ]
        return out
    except (ValueError, TypeError, KeyError) as exc:
        raise ServiceError("INFERENCE_PROTOCOL", "invalid analysis", 502) from exc


@router.post("/{kind}")
async def recognize(kind: str, request: Request, response: Response):
    state = request.app.state
    principal = paired(request, response)
    if kind not in PROVIDERS:
        raise ServiceError("FORBIDDEN", "outside Android session", 403)
    headers = request.headers
    binding = validate_selection(
        principal.subject,
        headers.get("x-client-reference"),
        headers.get("x-source-sha256"),
        headers.get("x-principal-sha256"),
    )
    if not binding:
        raise ServiceError("EVIDENCE_REQUIRED", "bind the selected file", 422)
    state.recognition.start(principal.subject)
    status = 500
    try:
        data = await asyncio.wait_for(selection(request, kind), 30)
        bind_bytes(binding, data)
        paired(request, response)
        result = await asyncio.to_thread(provider, kind, state.auth.inference_token(principal), binding, data)
        paired(request, response)
        clean = report(kind, result, binding)
        status = 200
        return clean
    except TimeoutError as exc:
        status = 408
        raise ServiceError("UPLOAD_TIMEOUT", "selection timed out", 408) from exc
    except ServiceError as exc:
        status = exc.status_code
        raise
    finally:
        state.recognition.finish(principal.subject, kind, status)
