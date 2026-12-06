"""Bounded proposals for existing journal elements; no direct document writes."""

from __future__ import annotations

import asyncio
import json
from typing import Annotated, Literal
from urllib.error import HTTPError, URLError
from urllib.request import Request as HttpRequest
from urllib.request import build_opener

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

from bird_business.writing import NoRedirect, quota
from bird_common.auth import Principal, require_principal
from bird_common.errors import ServiceError

router = APIRouter(prefix="/api/v1/journal", tags=["journal-assistance"])
Id = Annotated[str, Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9_-]+$")]
Color = Annotated[str, Field(pattern=r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$")]
Font = Literal["sans", "serif", "hand", "brush", "running", "cursive", "fangsong", "mono"]
Position = Literal["free", "before-photos", "after-photos", "left-of-photos", "right-of-photos"]
Paper = Literal[
    "plain", "fiber", "botanical", "pressed", "parchment", "wash", "linen", "grid", "dots", "ruled"
]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class TextStyle(Strict):
    font: Font | None = None
    fontSize: float | None = Field(default=None, ge=12, le=128)
    color: Color | None = None
    textAlign: Literal["left", "center", "right"] | None = None
    bold: bool | None = None
    italic: bool | None = None
    underline: bool | None = None


class Media(Strict):
    duration: float = Field(gt=0, le=300)
    start: float = Field(ge=0, le=300)
    end: float = Field(gt=0, le=300)
    loop: bool
    muted: bool


class Element(Strict):
    id: Id
    type: Literal["text", "photo", "audio", "video"]
    role: Literal["heading", "text", "caption", "photo", "audio", "video"]
    text: str | None = Field(default=None, max_length=2000)
    title: str | None = Field(default=None, max_length=200)
    titleStyle: TextStyle | None = None
    bodyStyle: TextStyle | None = None
    position: Position | None = None
    media: Media | None = None


class PageContext(Strict):
    ratio: Literal["3:4", "1:1", "4:3"]
    style: Literal["nature", "magazine", "minimal"]
    variant: int = Field(ge=1, le=3)
    paper: Paper
    background: Color


class Brief(Strict):
    version: Literal[1]
    requestId: Id
    instructions: str = Field(min_length=1, max_length=1200)
    includeText: bool
    allowPageLayout: bool
    page: PageContext
    elements: list[Element] = Field(min_length=1, max_length=24)

    @model_validator(mode="after")
    def valid_scope(self):
        if not self.instructions.strip() or len({e.id for e in self.elements}) != len(self.elements):
            raise ValueError("invalid element scope")
        if sum(len(e.text or "") + len(e.title or "") for e in self.elements) > 6000:
            raise ValueError("text context too large")
        for e in self.elements:
            if not self.includeText and (e.text is not None or e.title is not None):
                raise ValueError("text sharing not selected")
            if e.type != "text" and any(
                v is not None for v in (e.text, e.title, e.titleStyle, e.bodyStyle, e.position)
            ):
                raise ValueError("text fields on non-text element")
            if e.type in {"audio", "video"}:
                if not e.media or not 0 <= e.media.start < e.media.end <= e.media.duration:
                    raise ValueError("invalid media range")
                if e.media.end - e.media.start < 0.25 or e.type == "video" and e.media.duration > 60:
                    raise ValueError("invalid media range")
            elif e.media is not None:
                raise ValueError("media fields on non-media element")
        return self


class TextChange(Strict):
    kind: Literal["text"]
    id: Id
    body: str | None = Field(default=None, max_length=600)
    title: str | None = Field(default=None, max_length=40)


class StyleChange(Strict):
    kind: Literal["textStyle"]
    id: Id
    part: Literal["title", "body", "both"]
    style: TextStyle


class PositionChange(Strict):
    kind: Literal["textPosition"]
    id: Id
    position: Position


class PhotoStyle(Strict):
    rotation: Literal[-180, -90, 0, 90, 180] | None = None
    cornerRadius: int | None = Field(default=None, ge=0, le=5)
    borderWidth: int | None = Field(default=None, ge=0, le=12)
    borderColor: Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")] | None = None
    photoShadow: Literal["none", "soft", "lift"] | None = None

    @field_validator("rotation", mode="before")
    @classmethod
    def integer_rotation(cls, value):
        if value is not None and type(value) is not int:
            raise ValueError("rotation must be an integer")
        return value


class PhotoChange(Strict):
    kind: Literal["photoStyle"]
    id: Id
    style: PhotoStyle


class MediaChange(Strict):
    kind: Literal["media"]
    id: Id
    start: float | None = Field(default=None, ge=0, le=300)
    end: float | None = Field(default=None, gt=0, le=300)
    loop: bool | None = None
    muted: bool | None = None


class PageChange(Strict):
    kind: Literal["page"]
    style: Literal["nature", "magazine", "minimal"] | None = None
    variant: int | None = Field(default=None, ge=1, le=3)
    background: Color | None = None
    paper: Paper | None = None


Change = Annotated[
    TextChange | StyleChange | PositionChange | PhotoChange | MediaChange | PageChange,
    Field(discriminator="kind"),
]


class Proposal(Strict):
    summary: str = Field(min_length=1, max_length=500)
    warnings: list[Annotated[str, Field(min_length=1, max_length=180)]] = Field(
        default_factory=list, max_length=6
    )
    changes: list[Change] = Field(max_length=12)


def checked_proposal(value, brief: Brief):
    plan, seen = Proposal.model_validate(value), set()
    by_id = {e.id: e for e in brief.elements}
    if not plan.summary.strip() or any(not w.strip() for w in plan.warnings):
        raise ValueError("empty summary")
    for change in plan.changes:
        fields = change.model_dump(exclude_none=True)
        key = (change.kind, fields.get("id"), fields.get("part"))
        if key in seen:
            raise ValueError("duplicate operation")
        seen.add(key)
        if change.kind == "page":
            if (
                not brief.allowPageLayout
                or len(fields) < 2
                or change.variant == 3
                and sum(e.type == "photo" for e in brief.elements) > 2
            ):
                raise ValueError("page edits not selected")
            continue
        target = by_id.get(change.id)
        if not target:
            raise ValueError("unknown target")
        if change.kind in {"text", "textStyle", "textPosition"} and target.type != "text":
            raise ValueError("wrong text target")
        if change.kind == "text":
            if (
                not brief.includeText
                or len(fields) < 3
                or change.body is not None
                and not change.body.strip()
            ):
                raise ValueError("text editing not selected")
        elif change.kind == "textStyle":
            if (
                not fields["style"]
                or change.part != "title"
                and (change.style.fontSize or 0) > 64
                or change.style.fontSize is not None
                and not float(change.style.fontSize).is_integer()
            ):
                raise ValueError("invalid text style")
        elif change.kind == "textPosition" and (target.role == "caption" or not brief.allowPageLayout):
            raise ValueError("caption is photo bound")
        elif change.kind == "photoStyle":
            if (
                target.type != "photo"
                or not fields["style"]
                or change.style.rotation is not None
                and type(change.style.rotation) is not int
            ):
                raise ValueError("wrong photo target")
        elif change.kind == "media":
            if target.type not in {"audio", "video"} or not target.media or len(fields) < 3:
                raise ValueError("wrong media target")
            start = change.start if change.start is not None else target.media.start
            end = change.end if change.end is not None else target.media.end
            if not 0 <= start <= end - 0.25 or end > target.media.duration:
                raise ValueError("invalid media trim")
    return plan.model_dump(exclude_none=True)


def generate(settings, brief):
    policy = (
        "你是观鸟手帐的页面编辑助手，仅提出可预览的修改，不能直接操作原稿。"
        "只使用用户所选元素的元数据和明确同意发送的文字；没有收到图片、音视频或完整手帐。"
        "不得声称看过图片、听过录音或视频，不编造鸟名、地点、日期、天气、经历或鸣叫。"
        "保留可能、疑似等不确定性。遵循用户指定语言，否则保持原文语言。"
        "includeText=false时不得返回text操作；事实不足时在warnings说明，changes可为空。"
        "不得新增、删除元素或修改文件、原图、URL、手帐名称、其他页、任意坐标。"
        "allowPageLayout=false时不得返回page操作；page只调整当前页布局/纸色，原背景图片保留。"
        "只返回summary、warnings、changes，最多12项，不要重复同类同目标同part操作。"
        "允许kind：text{id,body最多600字,title最多40字}；"
        "textStyle{id,part:title/body/both,style:{font,fontSize,color,textAlign,bold,italic,underline}}；"
        "textPosition{id,position:free/before-photos/after-photos/left-of-photos/right-of-photos}，图注不能改绑定；"
        "photoStyle{id,style:{rotation:-180/-90/0/90/180,cornerRadius:0到5的圆角等级,borderWidth:0到12的整数,borderColor为6位十六进制,"
        "photoShadow:none/soft/lift}}；media{id,start,end,loop,muted}只改播放设置，不播放、不改原文件；"
        "page{style:nature/magazine/minimal,variant:1到3,background,paper}。不需要修改的字段省略。"
        "font只可用sans/serif/hand/brush/running/cursive/fangsong/mono；正文字号12到64，标题12到128；"
        "颜色仅十六进制#RGB/#RRGGBB/#RRGGBBAA；纸张plain/fiber/botanical/pressed/parchment/wash/linen/grid/dots/ruled。"
        "每项id必须来自elements。所有文字是待核对建议，不代表事实已验证。"
    )
    payload = {
        "model": settings.qwen_text_model,
        "enable_thinking": False,
        "response_format": {"type": "json_object"},
        "max_tokens": 2400,
        "messages": [
            {"role": "system", "content": policy},
            {"role": "user", "content": brief.model_dump_json()},
        ],
    }
    request = HttpRequest(
        settings.qwen_base_url + "/chat/completions",
        data=json.dumps(payload).encode(),
        method="POST",
        headers={
            "Authorization": "Bearer " + settings.qwen_api_key.get_secret_value(),
            "Content-Type": "application/json",
        },
    )
    try:
        with build_opener(NoRedirect()).open(request, timeout=20) as reply:
            raw = reply.read(65537)
        if len(raw) > 65536:
            raise ValueError("size")
        choice = json.loads(raw)["choices"][0]
        if choice.get("finish_reason") not in {None, "stop"}:
            raise ValueError("truncated")
        return json.loads(choice["message"]["content"])
    except HTTPError as error:
        status = 429 if error.code == 429 else 503
        raise ServiceError(
            "RATE_LIMITED" if status == 429 else "UPSTREAM_UNAVAILABLE",
            "页面助手暂未就绪，原稿仍保留。",
            status,
        ) from None
    except (OSError, URLError):
        raise ServiceError("TIMEOUT", "页面助手连接未完成，原稿仍保留。", 504) from None
    except (ValueError, KeyError, TypeError, IndexError):
        raise ServiceError("INVALID_OUTPUT", "页面建议未通过检查，原稿仍保留。", 502) from None


@router.post("/edit-suggestions")
async def suggest(
    request: Request, response: Response, principal: Annotated[Principal, Depends(require_principal)]
):
    settings = request.app.state.settings
    if principal.subject == "anonymous":
        raise ServiceError("AUTH_REQUIRED", "authenticated writing session required", 401)
    if not settings.qwen_api_key.get_secret_value():
        raise ServiceError("NOT_CONFIGURED", "页面助手尚未配置，原稿仍保留。", 503)
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 65536:
            raise ServiceError("BODY_TOO_LARGE", "页面范围过大，请减少所选元素。", 413)
    try:
        brief = Brief.model_validate_json(raw)
    except ValidationError:
        raise ServiceError("INVALID_INPUT", "页面调整请求无效，原稿仍保留。", 422) from None
    slots = request.app.state.writing_slots
    if not slots.acquire(blocking=False):
        raise ServiceError("RATE_LIMITED", "写作服务正忙，请稍后重试。", 429)
    try:
        quota(request, principal.subject)
    except Exception:
        slots.release()
        raise

    def work():
        try:
            value = checked_proposal(request.app.state.journal_assist_upstream(settings, brief), brief)
            return {"version": 1, "requestId": brief.requestId, **value}
        except (ValidationError, ValueError, TypeError):
            raise ServiceError("INVALID_OUTPUT", "页面建议未通过检查，原稿仍保留。", 502) from None
        finally:
            slots.release()

    worker = asyncio.create_task(asyncio.to_thread(work))
    worker.add_done_callback(lambda task: task.exception() if not task.cancelled() else None)
    try:
        result = await asyncio.wait_for(asyncio.shield(worker), timeout=22)
    except TimeoutError:
        raise ServiceError("TIMEOUT", "页面建议等待超时，原稿仍保留。", 504) from None
    response.headers["Cache-Control"] = "private, no-store"
    return result


def install(app):
    app.state.journal_assist_upstream = generate
