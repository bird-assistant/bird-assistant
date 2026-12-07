"""Account scope for local encounter comparison; no new model or cloud media store."""

from typing import Annotated

from fastapi import APIRouter, Depends, Response

from bird_business.community import Member
from bird_common.auth import Principal, require_principal
from bird_common.evidence import principal_tag, require_evidence_caller

router = APIRouter(prefix="/api/v1/community/encounters", tags=["encounter-evidence"])


@router.get("/capabilities")
def scope(owner: Member, principal: Annotated[Principal, Depends(require_principal)], response: Response):
    require_evidence_caller(principal.subject)
    response.headers.update({"Cache-Control": "private,no-store", "Vary": "Authorization"})
    return {
        "version": 1,
        "owner": owner,
        "principal_sha256": principal_tag(principal.subject),
        "maxPhotos": 4,
        "maxAudio": 1,
        "scorePolicy": "separate-native-scales",
        "audioScope": "encounter",
        "reportStorage": "local",
        "automaticSpeciesConfirmation": False,
    }
