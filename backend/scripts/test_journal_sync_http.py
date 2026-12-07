"""Run the real compiled mini-program sync client against a controlled real HTTP service."""

import argparse
import base64
import json
import os
import socket
import subprocess
import tempfile
import threading
import time
import wave
from pathlib import Path

import httpx
import uvicorn
from PIL import Image

from bird_business.app import create_app
from bird_business.config import BusinessSettings


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--client-root", type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="bird-sync-http-") as folder:
        root = Path(folder)
        for name, color in (("photo", "green"), ("undo", "blue")):
            Image.new("RGB", (64, 64), color).save(root / (name + ".jpg"))
        with wave.open(str(root / "audio.wav"), "wb") as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(8000)
            output.writeframes(b"\0\0" * 8000)
        subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                "color=c=green:s=64x64:d=1",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                str(root / "video.mp4"),
            ],
            check=True,
        )
        app = create_app(
            BusinessSettings(
                database_path=root / "sync.sqlite",
                api_keys="controlled-sync-review",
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
            # This loopback fixture must not inherit a workstation's external HTTP/SOCKS proxy.
            with httpx.Client(base_url=origin, trust_env=False) as client:
                for index, key in enumerate(("a", "b")):
                    token = app.state.auth.issue("sync-http-device-" + key)
                    result = client.put(
                        "/api/v1/community/account",
                        headers={"Authorization": "Bearer " + token},
                        json={
                            "handle": "syncfixture" + str(index + 1),
                            "nickname": "原稿核对" + str(index + 1),
                        },
                    )
                    result.raise_for_status()
                    tokens["bird_" + key * 32] = token
            fixture = {
                "origin": origin,
                "tokens": tokens,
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
            subprocess.run(
                ["node", "tests/helpers/sync-http-contract.cjs"],
                cwd=args.client_root,
                env={**os.environ, "BIRD_SYNC_FIXTURE": json.dumps(fixture)},
                check=True,
            )
        finally:
            server.should_exit = True
            thread.join(timeout=10)
            sock.close()


if __name__ == "__main__":
    main()
