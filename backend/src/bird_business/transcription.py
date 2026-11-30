"""Explicit, bounded cloud speech input. Audio is not stored or sent as a chat message."""

from __future__ import annotations

import asyncio
import base64
import binascii
import json
import threading
import time
import wave
from datetime import datetime, timedelta, timezone
from io import BytesIO
from typing import Annotated, Literal
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, build_opener
from urllib.request import Request as HttpRequest

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from bird_common.auth import Principal, require_principal
from bird_common.errors import ServiceError

router = APIRouter(tags=["speech-input"])
MAX_AUDIO = 3 * 1024 * 1024
MAX_BODY = 4 * 1024 * 1024 + 1024
BEIJING = timezone(timedelta(hours=8))


class Transcription(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    version: Literal[1]
    requestId: str = Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9_-]+$")
    wav: str = Field(min_length=4, max_length=4 * 1024 * 1024)


def clean_wav(encoded: str) -> bytes:
    try:
        raw = base64.b64decode(encoded, validate=True)
        if not raw or len(raw) > MAX_AUDIO:
            raise ValueError()
        with wave.open(BytesIO(raw), "rb") as source:
            if (
                source.getnchannels(),
                source.getsampwidth(),
                source.getframerate(),
                source.getcomptype(),
            ) != (1, 2, 16000, "NONE"):
                raise ValueError()
            frames = source.getnframes()
            # The recorder requests 30 seconds; allow its existing 500ms native-stop tolerance.
            if not 16000 <= frames <= 488000:
                raise ServiceError("AUDIO_DURATION", "speech must be 1–30 seconds", 422)
            samples = source.readframes(frames)
            if len(samples) != frames * 2:
                raise ValueError()
        output = BytesIO()
        with wave.open(output, "wb") as target:
            target.setnchannels(1)
            target.setsampwidth(2)
            target.setframerate(16000)
            target.writeframes(samples)
        return output.getvalue()
    except (ValueError, binascii.Error, wave.Error, EOFError):
        raise ServiceError("INVALID_AUDIO", "speech must be mono 16kHz PCM WAV", 422) from None


def quota(request: Request, owner: str):
    day = datetime.now(BEIJING).date().isoformat()
    with request.app.state.community.transaction() as db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS speech_usage "
            "(owner TEXT,day TEXT,n INTEGER NOT NULL,PRIMARY KEY(owner,day))"
        )
        row = db.execute("SELECT n FROM speech_usage WHERE owner=? AND day=?", (owner, day)).fetchone()
        if row and row[0] >= request.app.state.settings.qwen_asr_daily_requests:
            raise ServiceError("RATE_LIMITED", "speech quota reached", 429)
        db.execute(
            "INSERT INTO speech_usage VALUES(?,?,1) ON CONFLICT(owner,day) DO UPDATE SET n=n+1", (owner, day)
        )


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def transcribe(settings, wav: bytes) -> str:
    payload = {
        "model": settings.qwen_asr_model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {
                        "type": "input_audio",
                        "input_audio": {
                            "data": "data:audio/wav;base64," + base64.b64encode(wav).decode("ascii")
                        },
                    }
                ],
            }
        ],
        "stream": False,
        # Omit a forced language so mixed Chinese/English speech can be recognized.
        "asr_options": {"enable_itn": True},
    }
    upstream = HttpRequest(
        settings.qwen_base_url + "/chat/completions",
        data=json.dumps(payload).encode(),
        method="POST",
        headers={
            "Authorization": "Bearer " + settings.qwen_api_key.get_secret_value(),
            "Content-Type": "application/json",
        },
    )
    try:
        started = time.monotonic()
        with build_opener(NoRedirect()).open(upstream, timeout=20) as reply:
            raw = reply.read(16385)
        if time.monotonic() - started > 20:
            raise TimeoutError()
        if len(raw) > 16384:
            raise ValueError()
        result = json.loads(raw)
        choice = result["choices"][0]
        if choice.get("finish_reason") not in {None, "stop"}:
            raise ValueError()
        return choice["message"]["content"]
    except HTTPError as error:
        code, status = {
            401: ("PROVIDER_AUTH", 503),
            403: ("PROVIDER_AUTH", 503),
            404: ("MODEL_UNAVAILABLE", 503),
            429: ("RATE_LIMITED", 429),
        }.get(error.code, ("UPSTREAM_UNAVAILABLE", 503))
        raise ServiceError(code, "speech provider unavailable", status) from None
    except (TimeoutError, URLError):
        raise ServiceError("TIMEOUT", "speech provider unavailable", 504) from None
    except (ValueError, KeyError, IndexError, TypeError):
        raise ServiceError("INVALID_OUTPUT", "speech response invalid", 502) from None


@router.post("/api/v1/journal/transcriptions")
async def transcription(
    request: Request, response: Response, principal: Annotated[Principal, Depends(require_principal)]
):
    if principal.subject == "anonymous":
        raise ServiceError("AUTH_REQUIRED", "authenticated speech session required", 401)
    settings = request.app.state.settings
    if not settings.qwen_asr_model or not settings.qwen_api_key.get_secret_value():
        raise ServiceError("NOT_CONFIGURED", "speech provider not configured", 503)
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > MAX_BODY:
            raise ServiceError("BODY_TOO_LARGE", "speech request too large", 413)
    try:
        brief = Transcription.model_validate_json(raw)
    except ValidationError:
        raise ServiceError("INVALID_INPUT", "speech request invalid", 422) from None
    wav = clean_wav(brief.wav)
    slots = request.app.state.transcription_slots
    if not slots.acquire(blocking=False):
        raise ServiceError("RATE_LIMITED", "speech service busy", 429)
    try:
        quota(request, principal.subject)
    except Exception:
        slots.release()
        raise

    def work():
        try:
            text = request.app.state.transcription_upstream(settings, wav)
            if (
                not isinstance(text, str)
                or len(text) > 2000
                or any(ord(c) < 32 and c not in "\n\r\t" for c in text)
            ):
                raise ServiceError("INVALID_OUTPUT", "speech response invalid", 502)
            if not text.strip():
                raise ServiceError("NO_SPEECH", "no intelligible speech", 422)
            return {"version": 1, "requestId": brief.requestId, "text": text.strip()}
        finally:
            # Cancelling an HTTP waiter does not free capacity while its provider is still running.
            slots.release()

    try:
        worker = asyncio.create_task(asyncio.to_thread(work))
        worker.add_done_callback(lambda task: task.exception() if not task.cancelled() else None)
        output = await asyncio.wait_for(asyncio.shield(worker), timeout=22)
    except TimeoutError:
        raise ServiceError("TIMEOUT", "speech request timed out", 504) from None
    response.headers["Cache-Control"] = "no-store"
    return output


def install(app):
    app.state.transcription_slots = threading.BoundedSemaphore(2)
    app.state.transcription_upstream = transcribe
