"""Request-linked timings containing operational metadata, never user content."""

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from time import monotonic

from bird_common.errors import ServiceError

LOGGER = logging.getLogger(__name__)
DIAGNOSTICS_VERSION = 1


@contextmanager
def trip_stage(
    request_id: str | None,
    stage: str,
    *,
    call: int | None = None,
    budget_seconds: float | None = None,
    tool: str | None = None,
) -> Iterator[None]:
    detail: dict[str, str | int] = {"stage": stage}
    if call is not None:
        detail["call"] = call
    if budget_seconds is not None:
        detail["budget_ms"] = round(budget_seconds * 1000)
    if tool is not None:
        detail["tool"] = tool if tool in {"get_forecast", "get_species_guide", "get_sightings"} else "unknown"
    started = monotonic()
    LOGGER.info("trip_stage_started", extra={"request_id": request_id, "detail": detail})
    try:
        yield
    except Exception as error:
        LOGGER.warning(
            "trip_stage_finished",
            extra={
                "request_id": request_id,
                "duration_ms": round(max(0, monotonic() - started) * 1000, 3),
                "detail": {
                    **detail,
                    "outcome": "error",
                    "error_code": error.code if isinstance(error, ServiceError) else "INTERNAL_ERROR",
                },
            },
        )
        raise
    else:
        LOGGER.info(
            "trip_stage_finished",
            extra={
                "request_id": request_id,
                "duration_ms": round(max(0, monotonic() - started) * 1000, 3),
                "detail": {**detail, "outcome": "ok"},
            },
        )
