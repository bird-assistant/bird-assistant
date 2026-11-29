"""Account-owned daily check-ins; no experience points or quiz rewards are assigned."""

from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response

from bird_business.community import DB, ROOT
from bird_business.community_models import Input
from bird_business.community_store import now
from bird_common.auth import Principal, require_principal
from bird_common.errors import ServiceError

router = APIRouter(prefix=ROOT + "/checkins", tags=["daily-check-ins"])
BEIJING = timezone(timedelta(hours=8))


class CheckIn(Input):
    version: Literal[1]


def checkin_owner(request: Request, principal: Annotated[Principal, Depends(require_principal)]):
    if principal.subject == "anonymous":
        raise ServiceError("AUTH_REQUIRED", "authenticated check-in account required", 401)
    return request.app.state.community.member(principal.subject)


Owner = Annotated[str, Depends(checkin_owner)]


def today():
    return datetime.now(BEIJING).date()


def summary(db, owner, current_day=None):
    current_day = current_day or today()
    days = [r[0] for r in db.execute("SELECT day FROM member_checkins WHERE owner=? ORDER BY day", (owner,))]
    known = set(days)
    best = run = 0
    previous = ""
    for day in days:
        before = (datetime.fromisoformat(day).date() - timedelta(days=1)).isoformat()
        run = run + 1 if before == previous else 1
        best = max(best, run)
        previous = day
    cursor = current_day if current_day.isoformat() in known else current_day - timedelta(days=1)
    streak = 0
    while cursor.isoformat() in known:
        streak += 1
        cursor -= timedelta(days=1)
    return {
        "version": 1,
        "today": current_day.isoformat(),
        "checkedIn": current_day.isoformat() in known,
        "streak": streak,
        "best": best,
        "total": len(days),
        "days": days[-31:],
    }


@router.get("")
def read_checkins(database: DB, owner: Owner, response: Response):
    response.headers["Cache-Control"] = "no-store"
    with database.transaction() as db:
        return summary(db, owner)


@router.post("")
def check_in(body: CheckIn, database: DB, owner: Owner, response: Response):
    current_day = today()
    with database.transaction() as db:
        added = db.execute(
            "INSERT OR IGNORE INTO member_checkins VALUES(?,?,?)", (owner, current_day.isoformat(), now())
        )
        response.status_code = 201 if added.rowcount else 200
        response.headers["Cache-Control"] = "no-store"
        return summary(db, owner, current_day)
