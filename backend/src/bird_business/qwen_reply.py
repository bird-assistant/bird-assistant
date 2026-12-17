"""Shared parsing for single-turn Qwen completions without tool calls."""

import json

from bird_common.errors import ServiceError


def completion_text(raw: bytes) -> str:
    # Check the envelope before treating a successful HTTP status as a model reply.
    envelope = json.loads(raw)
    choices = envelope.get("choices") if isinstance(envelope, dict) else None
    if not isinstance(choices, list) or not choices:
        raise ValueError("missing choices")
    choice = choices[0]
    if not isinstance(choice, dict) or choice.get("finish_reason") not in (None, "stop"):
        raise ValueError("incomplete choice")
    message = choice.get("message")
    if not isinstance(message, dict) or not isinstance(message.get("content"), str):
        raise ValueError("invalid message")
    return message["content"]


def provider_error(status: int, message: str) -> ServiceError:
    # Never propagate provider credentials, original text, or upstream status as app login failure.
    code, public_status = {
        400: ("PROVIDER_INPUT", 502),
        401: ("PROVIDER_AUTH", 503),
        403: ("PROVIDER_AUTH", 503),
        404: ("MODEL_UNAVAILABLE", 503),
        408: ("TIMEOUT", 504),
        429: ("RATE_LIMITED", 429),
        504: ("TIMEOUT", 504),
    }.get(status, ("UPSTREAM_UNAVAILABLE", 503))
    return ServiceError(code, message, public_status)
