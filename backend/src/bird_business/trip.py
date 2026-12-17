import json
from datetime import UTC, date, datetime, timedelta
from hashlib import sha256
from threading import BoundedSemaphore
from time import monotonic
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from bird_business.community import DB, Member, limited, species_name, taxon
from bird_business.community_geo import distance_km as distance
from bird_business.community_store import now
from bird_business.trip_advice import BEIJING
from bird_business.trip_diagnostics import DIAGNOSTICS_VERSION, trip_stage
from bird_business.trip_evidence import TripEvidence
from bird_business.trip_harness import VERSION, Answer, Brief, dump, run_harness
from bird_business.trip_parks import park_points
from bird_common.errors import ServiceError

router = APIRouter(prefix="/api/v1/map", tags=["trip-planner"])
SLOTS = BoundedSemaphore(4)
Question = Annotated[str, Field(min_length=1, max_length=240)]


class Trip(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    date: date
    startHour: int = Field(ge=0, le=23)
    startMinute: int = Field(default=0, ge=0, le=59, strict=True)
    hours: Literal[1, 2, 3, 4]
    radius: Literal[10, 30, 50, 80]
    species: str = Field(default="", max_length=100)
    speciesIds: list[Annotated[str, Field(min_length=1, max_length=100)]] = Field(
        default_factory=list, max_length=5
    )
    question: Question
    requestId: str = Field(pattern=r"^[a-zA-Z0-9_-]{8,80}$")
    parentTurn: str | None = Field(default=None, pattern=r"^[a-f0-9]{32}$")


def nearby(db, point, radius, species_ids, today, month):
    species_filter = " AND p.species IN (" + ",".join("?" for _ in species_ids) + ")" if species_ids else ""
    rows = db.execute(
        """SELECT p.id,p.lat,p.lon,p.day,p.species,t.name,t.english,
        json_extract(p.display,'$.placeName') place FROM publications p JOIN taxa t ON t.id=p.species
        WHERE p.channel='map' AND p.status='approved' AND t.sensitive=0 AND p.lat BETWEEN ? AND ?
        AND p.lon IS NOT NULL AND p.day BETWEEN ? AND ?"""
        + species_filter
        + " ORDER BY p.day DESC,p.id",
        (
            point["latitude"] - radius / 110,
            point["latitude"] + radius / 110,
            (today - timedelta(days=365)).isoformat(),
            today.isoformat(),
            *species_ids,
        ),
    )
    sites = {}
    for row in rows:
        lat, lon = row["lat"], row["lon"]
        km = distance(point["latitude"], point["longitude"], lat, lon)
        if km > radius:
            continue
        site = sites.setdefault(
            (lat, lon),
            {
                "name": row["place"] or "公开鸟讯区域",
                "point": {"latitude": lat, "longitude": lon},
                "km": round(km, 1),
                "count": 0,
                "latest": row["day"],
                "seasonal": 0,
                "birds": {},
            },
        )
        site["count"] += 1
        site["seasonal"] += int(row["day"][5:7] == month)
        bird = site["birds"].setdefault(
            row["species"],
            {
                "id": row["species"],
                "name": row["name"] or row["english"],
                "record": row["id"],
                "latest": row["day"],
                "count": 0,
            },
        )
        bird["count"] += 1
    for site in sites.values():
        site["richness"] = len(site["birds"])
        site["birds"] = sorted(
            site["birds"].values(), key=lambda bird: (bird["latest"], bird["count"]), reverse=True
        )[: max(4, len(species_ids))]
    return list(sites.values())


def requested_taxa(db, body, history):
    if body.speciesIds:
        if body.species and body.species not in body.speciesIds:
            raise ServiceError("TRIP_SPECIES", "单选与多选鸟种不一致", 422)
        return [taxon(db, key) for key in dict.fromkeys(body.speciesIds)]
    if body.species:
        return [taxon(db, body.species)]
    for question in [body.question, *(row["content"] for row in reversed(history) if row["role"] == "user")]:
        if any(term in question for term in ("所有鸟种", "不限鸟种", "不限定鸟种")):
            return []
        found = db.execute(
            """SELECT * FROM taxa WHERE (length(name)>=2 AND instr(?,name)>0)
            OR (instr(name,'(')>1 AND instr(?,trim(substr(name,1,instr(name,'(')-1)))>0)
            OR (instr(name,'(')>1 AND instr(?,rtrim(substr(name,instr(name,'(')+1),')'))>0)
            OR (length(english)>2 AND instr(lower(?),lower(english))>0)
            ORDER BY length(name) DESC LIMIT 1""",
            (question, question, question, question),
        ).fetchone()
        if found:
            return [dict(found)]
    return []


def local_parks(point, radius):
    parks = []
    for park in park_points():
        km = distance(
            point["latitude"], point["longitude"], park["point"]["latitude"], park["point"]["longitude"]
        )
        if km <= radius:
            parks.append({**park, "km": round(km, 1)})
    return sorted(parks, key=lambda park: park["km"])


def reserve(db, owner, body, current, settings):
    expiry = (current - timedelta(hours=1)).astimezone(UTC).isoformat()
    db.execute("DELETE FROM trip_turns WHERE created<?", (expiry,))
    db.execute("DELETE FROM trip_requests WHERE created<?", (expiry,))
    # Existing on-the-hour request receipts remain valid after deployment.
    excluded = set() if body.speciesIds else {"speciesIds"}
    if not body.startMinute:
        excluded.add("startMinute")
    fingerprint = sha256(body.model_dump_json(exclude=excluded).encode()).hexdigest()
    existing = db.execute(
        "SELECT * FROM trip_turns WHERE owner=? AND request=?", (owner, body.requestId)
    ).fetchone()
    if existing:
        if existing["fingerprint"] != fingerprint:
            raise ServiceError("TRIP_CONFLICT", "本次请求编号已用于其他问题", 409)
        if existing["response"]:
            return existing["turn"], [], json.loads(existing["response"])
        raise ServiceError("TRIP_IN_PROGRESS", "本次咨询正在处理，请稍后重试", 409)
    history = []
    if body.parentTurn:
        parent = db.execute(
            "SELECT history FROM trip_turns WHERE owner=? AND turn=? AND history IS NOT NULL",
            (owner, body.parentTurn),
        ).fetchone()
        if not parent:
            raise ServiceError("TRIP_EXPIRED", "对话已过期，请开启新咨询", 410)
        history = json.loads(parent["history"])
    if not settings.trip_api_key.get_secret_value():
        raise ServiceError("TRIP_NOT_CONFIGURED", "管理员尚未配置云端模型 API", 503)
    limited(db, "trip_requests", "owner", owner, 12)
    if db.execute("SELECT count(*) FROM trip_requests").fetchone()[0] >= settings.trip_global_hourly:
        raise ServiceError("TRIP_QUOTA", "本小时出行咨询额度已用完", 429)
    turn = uuid4().hex
    db.execute("INSERT INTO trip_requests(owner,created) VALUES(?,?)", (owner, now()))
    db.execute(
        "INSERT INTO trip_turns(owner,request,turn,fingerprint,created) VALUES(?,?,?,?,?)",
        (owner, body.requestId, turn, fingerprint, now()),
    )
    return turn, history, None


def collect(database, body, history, current, start):
    # Private origin drives distance/radius calculations; model context stays coarse.
    point = {"latitude": body.latitude, "longitude": body.longitude}
    with database.transaction() as db:
        targets = requested_taxa(db, body, history)
        target_names = {bird["id"]: species_name(bird) for bird in targets}
        sites = nearby(db, point, body.radius, target_names, current.date(), body.date.strftime("%m"))
    closest = sorted(sites, key=lambda site: (site["km"], -date.fromisoformat(site["latest"]).toordinal()))
    first_sites = {}
    for site in closest:
        for bird in site["birds"]:
            if bird["id"] in target_names:
                first_sites.setdefault(bird["id"], site)
    recent = sorted(sites, key=lambda site: site["latest"], reverse=True)[:2]
    richest = sorted(sites, key=lambda site: (site["richness"], site["seasonal"]), reverse=True)[:2]
    selection = []
    for site in [*first_sites.values(), *closest[:4], *recent, *richest]:
        if site not in selection:
            selection.append(site)
    protected = any(bird["sensitive"] for bird in targets)
    parks = [] if protected or (targets and not sites) else local_parks(point, body.radius)
    parks.sort(
        key=lambda park: (
            not (park["name"] in body.question or park["name"].removeprefix("北京") in body.question),
            park["km"],
        )
    )
    parks = parks[:4]
    evidence = TripEvidence(database, point, start, body.hours, selection, parks, target_names)
    for name in dict.fromkeys(
        [
            *target_names.values(),
            *(bird["name"] for site in selection[:2] for bird in site["birds"][:1]),
        ]
    ):
        if name:
            evidence.call("get_species_guide", json.dumps({"name": name}))
    context = {
        "question": body.question,
        "focus": "、".join(target_names.values()),
        "targetCoverage": [
            {"id": key, "name": name, "hasRecords": key in first_sites} for key, name in target_names.items()
        ],
        "start": start.isoformat(),
        "hours": body.hours,
        "radiusKm": body.radius,
        "areaGCJ02": {key: round(value, 1) for key, value in point.items()},
        "protectedSpecies": protected,
    }
    return context, evidence


def records_answer(context, evidence, *, timed_out=False):
    names = context["focus"]
    scope = f"出发区域{context['radiusKm']}公里内，过去一年"
    destinations = list(evidence.sites)[:3]
    if destinations:
        site = evidence.sites[destinations[0]]
        bird = site["birds"][0]
        headline = f"可从有{bird['name']}公开记录的区域开始"
        detail = f"{site['displayName']}最近一条{bird['name']}记录是{bird['latest']}。"
        uncertainty = "确切位置和当天是否能遇见，仍需现场观察。"
    else:
        focus = names if len(names) <= 70 else "所选鸟种"
        headline = f"{focus}暂无附近公开记录"
        detail = f"{scope}没有检索到{names + '的' if names else ''}公开鸟讯。"
        uncertainty = "当地仍可能有鸟活动。可以扩大搜索范围，或更换出发区域再查。"
    if timed_out:
        headline = "规划超时 · " + headline
        detail = "云端规划超时，以下为公开鸟讯检索结果。" + detail
    return Answer(
        answer=detail + uncertainty,
        brief=Brief(
            headline=headline,
            reasons=[detail] if len(detail) <= 130 else [],
            watchFor=[],
            preparation=[],
            uncertainty=[uncertainty],
        ),
        destinations=destinations,
        sources=["F0", *destinations, *(guide["id"] for guide in evidence.guides.values())][:18],
        stages=[],
    )


@router.get("/trip-capabilities")
def trip_capabilities(request: Request, response: Response, owner: Member):
    """Readiness and deployed contract only; no provider request or quota reservation."""
    response.headers["Cache-Control"] = "no-store"
    settings = request.app.state.settings
    return {
        "version": 1,
        "configured": bool(settings.trip_api_key.get_secret_value()),
        "model": settings.trip_model,
        "budgetedLookups": 1,
        "diagnosticsVersion": DIAGNOSTICS_VERSION,
        "privateOriginPrecision": 1,
        "minutePrecision": True,
        "ranges": [10, 30, 50, 80],
    }


@router.post("/trip-plan")
def trip_plan(body: Trip, request: Request, database: DB, owner: Member):
    settings = request.app.state.settings
    metrics = request.app.state.metrics
    current = datetime.now(BEIJING)
    start = datetime.combine(body.date, datetime.min.time(), BEIJING).replace(
        hour=body.startHour, minute=body.startMinute
    )
    if not current.date() <= body.date <= current.date() + timedelta(days=6) or start < current.replace(
        minute=0, second=0, microsecond=0
    ):
        raise ServiceError("TRIP_TIME", "请选择未来七天内尚未结束的出发时段", 422)
    if not SLOTS.acquire(blocking=False):
        raise ServiceError("TRIP_BUSY", "出行顾问正在处理其他咨询，请稍后重试", 429)
    turn = None
    try:
        with database.transaction() as db:
            turn, history, cached = reserve(db, owner, body, current, settings)
        if cached is not None:
            metrics.trip_runs.labels("cached").inc()
            return cached
        started_at = monotonic()
        deadline = started_at + 48
        request_id = getattr(request.state, "request_id", None)
        with trip_stage(request_id, "collect"):
            context, evidence = collect(database, body, history, current, start)
        collected_at = monotonic()
        engine, model = "public-records", "公开地图鸟讯检索"
        trace = {"version": VERSION, "calls": 0, "tools": 0, "tokens": 0, "lookupTimedOut": False}
        if context["focus"] and not evidence.sites:
            trace["recordsReason"] = "NO_TARGET_SITES"
            answer = records_answer(context, evidence)
        else:
            try:
                answer = run_harness(
                    settings, context, history, evidence, deadline, trace=trace, request_id=request_id
                )
            except ServiceError as error:
                if error.code != "TRIP_TIMEOUT":
                    raise
                trace["fallbackReason"] = error.code
                answer = records_answer(context, evidence, timed_out=True)
            else:
                if evidence.addresses_targets(answer):
                    engine, model = "dashscope", settings.trip_model
                else:
                    trace["recordsReason"] = "TARGET_MISMATCH"
                    answer = records_answer(context, evidence)
        # Return durations only. A replay keeps the original processing times.
        trace["collectionMs"] = max(0, round((collected_at - started_at) * 1000))
        trace["planningMs"] = max(0, round((monotonic() - collected_at) * 1000))
        response = {
            **evidence.render(answer),
            "turn": turn,
            "engine": engine,
            "model": model,
            "focus": context["focus"],
            "targetCoverage": context["targetCoverage"],
            "start": start.isoformat(),
            "end": (start + timedelta(hours=body.hours)).isoformat(),
            "trace": trace,
        }
        turns = [
            *history,
            {"role": "user", "content": body.question},
            {"role": "assistant", "content": answer.answer},
        ][-6:]
        with database.transaction() as db:
            db.execute(
                "UPDATE trip_turns SET history=?,response=? WHERE turn=?", (dump(turns), dump(response), turn)
            )
        metrics.trip_runs.labels("timeout_records" if "fallbackReason" in trace else "success").inc()
        metrics.trip_tokens.inc(trace["tokens"])
        return response
    except Exception as error:
        metrics.trip_runs.labels(error.code if isinstance(error, ServiceError) else "internal").inc()
        if turn:
            with database.transaction() as db:
                db.execute("DELETE FROM trip_turns WHERE turn=? AND response IS NULL", (turn,))
        raise
    finally:
        SLOTS.release()
