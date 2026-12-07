"""Bind an inference response to one authenticated caller, request and uploaded byte sequence.

This is transport provenance, not a signature or a calibrated species confidence.
"""

import hashlib
import hmac
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from bird_common.errors import ServiceError


class EvidenceBinding(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: Literal[1] = 1
    client_reference: str = Field(min_length=1, max_length=100)
    source_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    principal_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")


def require_evidence_caller(subject):
    if subject == "anonymous":
        raise ServiceError("AUTH_REQUIRED", "authenticated evidence scope required", 401)


def principal_tag(subject):
    return hashlib.sha256(("bird-evidence-v1\0" + subject).encode()).hexdigest()


def validate_selection(subject, reference, source_sha, expected_principal):
    if source_sha is None and expected_principal is None:
        return None
    require_evidence_caller(subject)
    if not (isinstance(reference, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,100}", reference)):
        raise ServiceError("EVIDENCE_REFERENCE", "evidence request reference is invalid", 422)
    if not (isinstance(source_sha, str) and re.fullmatch(r"[a-f0-9]{64}", source_sha)):
        raise ServiceError("EVIDENCE_DIGEST", "evidence source digest is invalid", 422)
    if not isinstance(expected_principal, str) or not hmac.compare_digest(
        expected_principal, principal_tag(subject)
    ):
        raise ServiceError("EVIDENCE_ACCOUNT_CHANGED", "evidence account changed before inference", 409)
    return EvidenceBinding(
        client_reference=reference, source_sha256=source_sha, principal_sha256=expected_principal
    )


def bind_bytes(binding, data):
    if binding and not hmac.compare_digest(hashlib.sha256(data).hexdigest(), binding.source_sha256):
        raise ServiceError("EVIDENCE_SOURCE_CHANGED", "uploaded bytes do not match the selected source", 409)
    return binding


def capabilities(subject, kind, maximum, ready=True):
    require_evidence_caller(subject)
    return {
        "version": 1,
        "kind": kind,
        "binding": "sha256-client-reference",
        "maxBytes": maximum,
        "principal_sha256": principal_tag(subject),
        "ready": ready,
    }
