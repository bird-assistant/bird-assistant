"""Bounded in-process real-time notification hub (SSE + WebSocket) for DM and group chat."""

from __future__ import annotations

import asyncio
import json
import secrets
import time
from collections import OrderedDict
from threading import Lock
from typing import Any

from fastapi import APIRouter, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse

from bird_business.community import Member
from bird_common.errors import ServiceError

ROOT = "/api/v1/community/realtime"
router = APIRouter(prefix=ROOT, tags=["realtime-chat"])

MAX_SUBSCRIBERS = 256
MAX_PER_MEMBER = 4
TICKET_TTL = 30
HEARTBEAT_SECONDS = 25.0


class RealtimeHub:
    def __init__(self) -> None:
        self._lock = Lock()
        self._subs: dict[str, list[tuple[asyncio.AbstractEventLoop, asyncio.Queue[dict[str, Any]]]]] = {}
        self._total = 0
        self._tickets: OrderedDict[str, tuple[str, float]] = OrderedDict()

    def issue_ticket(self, member_id: str) -> str:
        token = "rt1." + secrets.token_urlsafe(24)
        now = time.monotonic()
        with self._lock:
            expired = [k for k, (_, exp) in self._tickets.items() if exp <= now]
            for k in expired:
                self._tickets.pop(k, None)
            self._tickets[token] = (member_id, now + TICKET_TTL)
            while len(self._tickets) > 512:
                self._tickets.popitem(last=False)
        return token

    def redeem_ticket(self, token: str | None) -> str | None:
        if not token or not token.startswith("rt1."):
            return None
        now = time.monotonic()
        with self._lock:
            entry = self._tickets.pop(token, None)
            if not entry or entry[1] <= now:
                return None
            return entry[0]

    def subscribe(self, member_id: str, loop: asyncio.AbstractEventLoop) -> asyncio.Queue[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=32)
        with self._lock:
            if self._total >= MAX_SUBSCRIBERS:
                raise ServiceError("REALTIME_BUSY", "实时连接已满，请稍后重试", 503)
            bucket = self._subs.setdefault(member_id, [])
            if len(bucket) >= MAX_PER_MEMBER:
                raise ServiceError("REALTIME_LIMIT", "当前账号同时开启的实时连接过多", 429)
            bucket.append((loop, queue))
            self._total += 1
        return queue

    def unsubscribe(self, member_id: str, queue: asyncio.Queue[dict[str, Any]]) -> None:
        with self._lock:
            bucket = self._subs.get(member_id)
            if not bucket:
                return
            kept = [item for item in bucket if item[1] is not queue]
            removed = len(bucket) - len(kept)
            if kept:
                self._subs[member_id] = kept
            else:
                self._subs.pop(member_id, None)
            self._total = max(0, self._total - removed)

    def publish(self, member_ids: list[str] | set[str], event: dict[str, Any]) -> int:
        targets: list[tuple[asyncio.AbstractEventLoop, asyncio.Queue[dict[str, Any]]]] = []
        with self._lock:
            for mid in set(member_ids):
                targets.extend(self._subs.get(mid, ()))
        delivered = 0
        for loop, queue in targets:
            if loop.is_closed():
                continue

            def _push(q=queue, payload=event):
                if q.full():
                    try:
                        q.get_nowait()
                    except asyncio.QueueEmpty:
                        pass
                try:
                    q.put_nowait(payload)
                except asyncio.QueueFull:
                    pass

            try:
                loop.call_soon_threadsafe(_push)
                delivered += 1
            except RuntimeError:
                pass
        return delivered

    def stats(self) -> dict[str, int]:
        with self._lock:
            return {"connections": self._total, "members": len(self._subs)}


@router.post("/ticket")
def issue_ws_ticket(request: Request, response: Response, owner: Member):
    response.headers["Cache-Control"] = "private, no-store"
    ticket = request.app.state.realtime.issue_ticket(owner)
    return {"ticket": ticket, "expiresIn": TICKET_TTL}


@router.get("/events")
async def sse_events(request: Request, owner: Member, once: int = 0):
    hub: RealtimeHub = request.app.state.realtime
    loop = asyncio.get_running_loop()
    queue = hub.subscribe(owner, loop)

    async def stream():
        try:
            yield f"event: ready\ndata: {json.dumps({'member': owner, 'type': 'ready'})}\n\n"
            if once:
                return
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=HEARTBEAT_SECONDS)
                    ev_type = str(event.get("type") or "message")
                    yield f"event: {ev_type}\ndata: {json.dumps(event, ensure_ascii=False)}\n\n"
                except TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            hub.unsubscribe(owner, queue)

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "private, no-cache, no-store",
            "X-Accel-Buffering": "no",
            "Vary": "Authorization",
        },
    )


def _ws_member(websocket: WebSocket) -> str:
    hub: RealtimeHub = websocket.app.state.realtime
    ticket = websocket.query_params.get("ticket")
    if ticket:
        member = hub.redeem_ticket(ticket)
        if not member:
            raise ServiceError("AUTH_INVALID", "invalid realtime ticket", 401)
        return member
    auth_header = websocket.headers.get("authorization")
    if not auth_header:
        raise ServiceError("AUTH_REQUIRED", "authorization or ticket required", 401)
    # Build a lightweight request-like wrapper for CommunityAuth verification.
    class _ScopeReq:
        def __init__(self, ws: WebSocket):
            self.headers = ws.headers
            self.url = ws.url
            self.method = "GET"
            self.app = ws.app
            self.state = ws.state

    principal = websocket.app.state.auth.verify_request(_ScopeReq(websocket))
    return websocket.app.state.community.member(principal.subject)


@router.websocket("/ws")
async def realtime_ws(websocket: WebSocket) -> None:
    hub: RealtimeHub = websocket.app.state.realtime
    try:
        member = _ws_member(websocket)
        queue = hub.subscribe(member, asyncio.get_running_loop())
    except ServiceError as exc:
        code = 4401 if exc.status_code == 401 else 4429 if exc.status_code == 429 else 4403
        await websocket.close(code=code, reason=exc.code)
        return
    try:
        await websocket.accept()
        await websocket.send_json({"type": "ready", "member": member})
        while True:
            try:
                event = await asyncio.wait_for(queue.get(), timeout=HEARTBEAT_SECONDS)
                await websocket.send_json(event)
            except TimeoutError:
                await websocket.send_json({"type": "ping", "ts": int(time.time())})
    except WebSocketDisconnect:
        pass
    finally:
        hub.unsubscribe(member, queue)
