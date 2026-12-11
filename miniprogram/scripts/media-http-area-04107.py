"""Round 0.4.107: compiled client + isolated real HTTP/SQLite/ffmpeg; generated diagnostic media.
Run with PYTHONPATH pointing to the checked-out backend src. No external provider is called.
"""

import argparse
import base64
import json
import os
import socket
import subprocess
import tempfile
import threading
import time
import hashlib
import shutil
from pathlib import Path

import httpx
import uvicorn
from PIL import Image, ImageDraw

from bird_business.app import create_app
from bird_business.config import BusinessSettings


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--client-root", type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="bird-media-http-") as folder:
        root = Path(folder)
        # Exact diagnostic fixtures, deliberately containing metadata and changing content.
        image = Image.new("RGB", (640, 400))
        draw = ImageDraw.Draw(image)
        for x in range(640):
            draw.line((x, 0, x, 399), fill=(x * 255 // 640, 100, 210 - x // 5))
        for index in range(8):
            draw.rectangle((20 + index * 75, 60, 70 + index * 75, 300), outline="white", width=4)
        draw.text((24, 24), "BIRD ASSISTANT | DIAGNOSTIC GRID | 640 x 400", fill="white")
        exif = Image.Exif()
        exif[270] = "Diagnostic fixture; no field identification claim"
        exif[271] = "ControlledTestDevice"
        image.save(root / "photo.jpg", exif=exif)
        image.transpose(Image.Transpose.FLIP_LEFT_RIGHT).save(root / "undo.jpg")
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
            "aevalsrc=0.2*sin(2*PI*(440+40*t)*t)|0.15*sin(2*PI*660*t):s=48000:d=6",
            "-c:a", "pcm_s16le", str(root / "audio.wav")], check=True)
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i",
            "testsrc2=size=640x360:rate=24:duration=4", "-f", "lavfi", "-i",
            "sine=frequency=880:sample_rate=48000:duration=4", "-c:v", "libx264",
            "-preset", "fast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
            str(root / "video.mp4")], check=True)
        metadata = {"photo": {"width": 640, "height": 400}, "audio": {"duration": 6},
                    "video": {"width": 640, "height": 360, "duration": 4}}
        fixture_records = []
        for name in ("photo.jpg", "undo.jpg", "audio.wav", "video.mp4"):
            file = root / name
            fixture_records.append({"name": name, "bytes": file.stat().st_size,
                                    "sha256": hashlib.sha256(file.read_bytes()).hexdigest()})
        if target := os.environ.get("BIRD_MEDIA_AREA_OUT"):
            output = Path(target)
            output.mkdir(parents=True, exist_ok=True)
            for entry in fixture_records:
                shutil.copyfile(root / entry["name"], output / entry["name"])
            (output / "fixture-manifest.json").write_text(json.dumps({"kind": "synthetic diagnostic media",
                "purpose": "real encoding, decoding, mixed attachments, copy verification; no model accuracy claim",
                "metadata": metadata, "files": fixture_records}, indent=2))
        app = create_app(
            BusinessSettings(
                database_path=root / "studio.sqlite",
                post_clips_enabled=True,
                api_keys="controlled-media-review",
                allow_anonymous=False,
                mobile_signing_key="d" * 64,
                wechat_app_id="",
                wechat_app_secret="",
                qwen_api_key="",
                trip_api_key="",
            )
        )
        sock = socket.socket()
        sock.bind(("127.0.0.1", 0))
        origin = "http://127.0.0.1:" + str(sock.getsockname()[1])
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(200):
                if server.started:
                    break
                time.sleep(0.02)
            if not server.started:
                raise RuntimeError("controlled service did not start")
            tokens = {}
            identities = []
            # This loopback fixture must not inherit a workstation's external HTTP/SOCKS proxy.
            with httpx.Client(base_url=origin, trust_env=False) as client:
                for index, key in enumerate(("a", "b", "c")):
                    token = app.state.auth.issue("media-http-device-" + key)
                    result = client.put(
                        "/api/v1/community/account",
                        headers={"Authorization": "Bearer " + token},
                        json={
                            "handle": "mediafixture" + str(index + 1),
                            "nickname": "原稿核对" + str(index + 1),
                        },
                    )
                    result.raise_for_status()
                    identities.append(result.json()["id"])
                    tokens[result.json()["id"]] = token
            with app.state.community.transaction() as db:
                first, second = sorted(identities[:2])
                db.execute(
                    "INSERT INTO friendships VALUES(?,?,?,'friends','2026-12-07')", (first, second, first)
                )
                db.execute(
                    "INSERT INTO bird_groups VALUES('studio-room',?,'湖畔媒体核对',"
                    "'2026-12-07','studio-room')",
                    (identities[1],),
                )
                for member in identities[:2]:
                    db.execute(
                        "INSERT INTO group_members VALUES('studio-room',?,'joined',?,'','')",
                        (member, identities[1]),
                    )
            fixture = {
                "origin": origin,
                "metadata": metadata,
                "tokens": tokens,
                "ids": identities,
                "staff": "controlled-media-review",
                "media": {
                    name: base64.b64encode((root / (name + extension)).read_bytes()).decode()
                    for name, extension in (
                        ("photo", ".jpg"),
                        ("undo", ".jpg"),
                        ("audio", ".wav"),
                        ("video", ".mp4"),
                    )
                },
            }
            (root / "fixture.json").write_text(json.dumps(fixture))
            subprocess.run(
                ["node", "tests/helpers/media-http-area-04107.cjs"],
                cwd=args.client_root,
                env={**os.environ, "BIRD_MEDIA_FIXTURE_PATH": str(root / "fixture.json")},
                check=True,
            )
            if target := os.environ.get("BIRD_MEDIA_CONSOLE_FIXTURE"):
                from media_studio_review_fixture import save

                save(app, target)
        finally:
            server.should_exit = True
            thread.join(timeout=10)
            sock.close()


if __name__ == "__main__":
    main()
