"""Real HTTP, real image/audio decoding, controlled inference. No provider accuracy claim."""

import argparse
import base64
import math
import os
import socket
import struct
import subprocess
import tempfile
import threading
import time
import wave
from contextlib import AsyncExitStack, asynccontextmanager
from pathlib import Path
from unittest.mock import Mock

import httpx
import uvicorn
from fastapi import FastAPI
from PIL import Image

from bird_audio.app import create_app as audio_app
from bird_audio.config import AudioSettings
from bird_business.app import create_app as business_app
from bird_business.config import BusinessSettings
from bird_business.photo_gateway import create_app as photo_app
from bird_common.catalog import load_catalog
from bird_vision.app import create_app as vision_app
from bird_vision.config import Settings
from bird_vision.domain import Box, DetectorOutput, RawDetection, SpeciesCandidate, SpeciesPrediction


class ControlledAudio:
    name = "controlled-audio-fixture"
    backend = "controlled-fixture"
    device = "cpu"
    score_type = "birdnet_confidence"
    ready = False

    def load(self):
        self.ready = True

    def predict(self, _window):
        return [0.83, 0.12, 0.06, 0.04, 0.03, 0.0, 0.0]

    def metadata(self):
        return {"revision": "controlled-http", "catalog_version": "v2026"}

    def close(self):
        self.ready = False


class Dispatch:
    def __init__(self, apps, startup):
        self.apps = apps
        self.life = FastAPI(lifespan=startup)

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            await self.life(scope, receive, send)
            return
        path = scope["path"]
        name = "audio" if path.startswith("/api/v1/audio/") else "business"
        if path.startswith("/api/v1/vision/"):
            name = "photo" if dict(scope["headers"]).get(b"x-bird-photo-review") == b"1" else "vision"
        await self.apps[name](scope, receive, send)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--client-root", type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="bird-encounter-http-") as folder:
        root = Path(folder)
        for name, color in (("one", "green"), ("two", "blue")):
            Image.new("RGB", (320, 240), color).save(root / (name + ".jpg"))
            Image.new("RGB", (320, 240), color).save(root / (name + "-upload.jpg"), quality=65)
        with wave.open(str(root / "audio.wav"), "wb") as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(8000)
            output.writeframes(
                b"".join(struct.pack("<h", int(5000 * math.sin(i / 13))) for i in range(48000))
            )
        key = "e" * 64
        settings = BusinessSettings(
            database_path=root / "encounters.sqlite",
            api_keys="controlled-review",
            allow_anonymous=False,
            mobile_signing_key=key,
            qwen_api_key="",
            trip_api_key="",
        )
        apps = {
            "business": business_app(settings),
            "photo": photo_app(settings, vendor=Mock()),
            "audio": audio_app(
                AudioSettings(
                    environment="test",
                    allow_anonymous=False,
                    api_keys="controlled-review",
                    mobile_signing_key=key,
                ),
                engine=ControlledAudio(),
            ),
            "vision": vision_app(
                Settings(
                    environment="test",
                    device="cpu",
                    detector_backend="mock",
                    species_backend="mock",
                    allow_anonymous=False,
                    mobile_signing_key=key,
                    min_recognizable_side_px=32,
                    photo_max_subjects=2,
                )
            ),
        }
        taxa = {t.scientific_name: t for t in load_catalog(Path("config/catalog/avilist_v2026_global.csv"))}
        birds = [taxa["Turdus merula"], taxa["Parus major"]]

        def controlled(images, top_k, **_kwargs):
            return [
                SpeciesPrediction(
                    candidates=(
                        SpeciesCandidate(
                            t.species_id,
                            t.scientific_name,
                            t.common_name_zh,
                            t.common_name_en,
                            0.76,
                            similarity=0.76,
                        ),
                    ),
                    accepted=True,
                    reason="controlled_fixture",
                    top_similarity=0.76,
                    margin=0.3,
                    candidate_count=1,
                    region_code=None,
                    catalog_version="v2026",
                )
                for i in range(len(images))
                for t in [birds[i % 2]]
            ]

        @asynccontextmanager
        async def startup(_app):
            async with AsyncExitStack() as stack:
                for app in apps.values():
                    await stack.enter_async_context(app.router.lifespan_context(app))
                visual = apps["vision"].state
                visual.detector.predict = lambda _image: DetectorOutput(
                    (RawDetection(Box(10, 20, 140, 220), 0.97), RawDetection(Box(180, 30, 310, 210), 0.96))
                )
                visual.species.classify = controlled
                visual.species.name = "controlled-vision-fixture"
                visual.species.backend = "controlled-fixture"
                visual.species.device = "controlled-test-device"
                visual.species.metadata = lambda: {"revision": "controlled-http", "catalog_version": "v2026"}
                yield

        sock = socket.socket()
        sock.bind(("127.0.0.1", 0))
        origin = "http://127.0.0.1:" + str(sock.getsockname()[1])

        def primary(data, mime, fields, headers):
            with httpx.Client(trust_env=False) as c:
                r = c.post(
                    origin + "/api/v1/vision/analyses",
                    headers=headers,
                    files={"image": ("bird.jpg", data, mime)},
                    data=fields,
                )
                r.raise_for_status()
                return r.json(), None

        server = uvicorn.Server(uvicorn.Config(Dispatch(apps, startup), log_level="error"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(200):
                if server.started:
                    break
                time.sleep(0.02)
            if not server.started:
                raise RuntimeError("encounter fixture did not start")
            apps["photo"].state.gateway.primary = primary
            users = []
            with httpx.Client(base_url=origin, trust_env=False) as c:
                for i in range(2):
                    token = apps["business"].state.auth.issue("encounter-device-" + str(i))
                    r = c.put(
                        "/api/v1/community/account",
                        headers={"Authorization": "Bearer " + token},
                        json={"handle": "encounter" + str(i), "nickname": "相遇核对" + str(i)},
                    )
                    r.raise_for_status()
                    users.append({"id": r.json()["id"], "token": token})
            fixture = {
                "origin": origin,
                "users": users,
                "media": {
                    name: base64.b64encode((root / name).read_bytes()).decode()
                    for name in ["one.jpg", "two.jpg", "one-upload.jpg", "two-upload.jpg", "audio.wav"]
                },
            }
            import json

            fixture_path = root / "client-fixture.json"
            fixture_path.write_text(json.dumps(fixture))
            subprocess.run(
                ["node", "tests/helpers/encounter-http.cjs"],
                cwd=args.client_root,
                env={**os.environ, "BIRD_ENCOUNTER_FIXTURE_FILE": str(fixture_path)},
                check=True,
            )
        finally:
            server.should_exit = True
            thread.join(timeout=10)
            sock.close()


if __name__ == "__main__":
    main()
