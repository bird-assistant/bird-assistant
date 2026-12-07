"""Local-only controlled HTTP/browser fixture; never point it at a production database."""

from __future__ import annotations

import io
import json
import math
import os
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

import test_private_books as private
import test_public_books as public
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from bird_business import book_storage as b
from bird_business.app import create_app
from bird_business.config import BusinessSettings

PORT = 8273
ORIGIN = f"http://127.0.0.1:{PORT}"
WORK = Path(tempfile.mkdtemp(prefix="bird-web-fixture-"))
settings = BusinessSettings(
    database_path=WORK / "fixture.sqlite",
    api_keys="book-review",
    allow_anonymous=False,
    mobile_signing_key="b" * 64,
    journal_web_origin=ORIGIN,
)


def archive():
    image = Image.new("RGB", (900, 650), "#afc4b0")
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 310, 900, 650), fill="#718d81")
    draw.ellipse((360, 210, 610, 400), fill="#e9e5ce")
    draw.ellipse((545, 195, 645, 300), fill="#354d3e")
    draw.polygon([(630, 230), (700, 245), (635, 257)], fill="#bd9153")
    draw.line([(70, 460), (850, 360)], fill="#445844", width=28)
    photo = io.BytesIO()
    image.save(photo, "PNG")
    audio = io.BytesIO()
    with wave.open(audio, "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(16000)
        file.writeframes(
            b"".join(
                struct.pack("<h", int(1500 * math.sin(i * 2 * math.pi * 440 / 16000))) for i in range(64000)
            )
        )
    movie = WORK / "fixture.mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=0x718d81:s=320x240:r=15:d=4",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(movie),
        ],
        check=True,
    )
    media = [photo.getvalue(), audio.getvalue(), movie.read_bytes()]

    def element(kind, ident, x, y, w, h, **kw):
        return dict(id=ident, type=kind, x=x, y=y, w=w, h=h, rotation=kw.pop("rotation", 0), **kw)

    def clip(kind, index, x):
        return element(
            kind,
            kind + "-clip",
            x,
            970,
            320,
            80,
            src="bird-readonly:media-" + str(index),
            media=dict(
                title="受控" + kind + "原片",
                duration=4,
                start=0.5,
                end=2.5,
                loop=False,
                muted=False,
                format="wav" if kind == "audio" else "mp4",
            ),
        )

    first = dict(
        id="first-page",
        background="#faf8ed",
        paper="fiber",
        elements=[
            element(
                "text",
                "heading",
                70,
                65,
                700,
                100,
                title="湖畔的清晨",
                text="林缘、水岸，和一段没有急着下结论的观察。",
                fontSize=22,
            ),
            element(
                "photo",
                "photo",
                75,
                210,
                740,
                500,
                src="bird-readonly:media-0",
                rotation=-2,
                borderWidth=8,
                borderColor="#fffefa",
                cornerRadius=5,
                photoShadow="soft",
            ),
            element(
                "text",
                "body",
                90,
                770,
                680,
                150,
                title="先记录，再核对",
                fontSize=23,
                text="看到一只鸟停在水边。鸟种仍不确定，先把确实看清的细节留下。\n这是本地受控图文与音视频示例。",
            ),
            clip("audio", 1, 70),
            clip("video", 2, 470),
            element("leaf", "leaf", 715, 60, 110, 120, rotation=12),
        ],
        strokes=[],
    )
    second = dict(
        id="second-page",
        background="#edf2e6",
        paper="grid",
        elements=[
            element(
                "text",
                "second-text",
                80,
                90,
                720,
                230,
                title="林间寻迹",
                fontSize=25,
                text="换一页，把下一次想核对的问题写下来。\n书签、搜索与页码都可以继续。",
            ),
            element(
                "photo",
                "second-photo",
                90,
                380,
                710,
                520,
                src="bird-readonly:media-0",
                zoom=1.3,
                cropX=75,
                cropY=50,
            ),
        ],
        strokes=[
            dict(
                tool="marker",
                color="#285b49",
                width=14,
                softness=0.5,
                points=[[90, 330], [400, 320], [760, 340]],
            )
        ],
    )
    doc = dict(
        version=2,
        title="水岸手帐 · 从清晨的湖畔到傍晚的林缘",
        width=900,
        height=1200,
        pages=[first, second],
        playback=dict(
            version=1,
            mode="layered",
            soundtrack=dict(pageId="first-page", elementId="audio-clip", volume=0.25, loop=True),
        ),
    )
    meta = dict(
        kind="bird-assistant-readonly-journal",
        version=3,
        created="2026-12-07T01:00:00Z",
        author="受控鸟友",
        document=doc,
        media=[
            dict(id="media-" + str(i), size=len(raw), extension=[".png", ".wav", ".mp4"][i])
            for i, raw in enumerate(media)
        ],
    )
    raw = json.dumps(meta, ensure_ascii=False, separators=(",", ":")).encode()
    output = b"BIRDRO01"
    output += struct.pack("<I", len(raw)) + raw + struct.pack("<I", b.checksum(raw))
    for item in media:
        output += item + struct.pack("<I", b.checksum(item))
    return output


app = create_app(settings)
with TestClient(app) as client:
    users = [{"Authorization": "Bearer " + app.state.auth.issue(name)} for name in ["author", "reader"]]
    ids = [
        client.put(
            private.ROOT + "/account",
            headers=h,
            json={"handle": "webfixture" + str(i), "nickname": ["林间拾羽", "水岸散步"][i]},
        ).json()["id"]
        for i, h in enumerate(users)
    ]
    with app.state.community.transaction() as db:
        first, second = sorted(ids)
        db.execute("INSERT INTO friendships VALUES(?,?,?,'friends','2026-12-07')", (first, second, first))
    info = {"origin": ORIGIN, "users": users, "ids": ids, "work": str(WORK)}
    for name in ["private", "public", "revocable"]:
        book, response, blob = private.upload(
            client, users[0], archive(), reference="web-" + name, allow_export=name == "public"
        )
        assert response.status_code == 200, response.text
        meta = response.json()
        sent = private.send(client, users[0], ids[1], book, reference="grant-" + name)
        assert sent.status_code in (200, 201), sent.text
        info[name] = {"id": book, "meta": meta}
        if name == "public":
            requested = public.submit(client, users[0], book, meta).json()
            assert public.review(client, book, requested).status_code == 200
            result = client.post(
                private.BOOK + "/" + book + "/web-publication",
                headers=users[0],
                json={
                    "sha256": meta["sha256"],
                    "publicationRevision": requested["publication"]["revision"],
                    "consent": True,
                },
            )
            revision = result.json()["webPublication"]["revision"]
            result = client.post(
                private.BOOK + "/" + book + "/web-review",
                headers=public.STAFF,
                json={"revision": revision, "sha256": meta["sha256"], "status": "approved"},
            )
            assert result.status_code == 200, result.text
    Path(os.environ.get("BIRD_WEB_FIXTURE_PATH", "/tmp/bird0483-fixture.json")).write_text(json.dumps(info))
app = create_app(settings)
