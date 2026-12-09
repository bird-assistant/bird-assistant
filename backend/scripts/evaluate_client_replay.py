"""Exercise exact client JPEG payloads through the real CPU detector and live API.

Inputs are licensed verification photographs or labelled controlled transformations.
The detector weights are external and are not redistributed. Species classification is
explicitly disabled; no result is a species identification or hosted acceptance.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import time
from email import policy
from email.parser import BytesParser
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from bird_vision.app import create_app
from bird_vision.config import Settings


def evaluate(manifest: Path, weights: Path, output: Path):
    logging.getLogger("httpx").setLevel(logging.WARNING)
    rows = json.loads(manifest.read_text())["rows"]
    settings = Settings(
        environment="test",
        detector_backend="yolo",
        device="cpu",
        model_path=weights.resolve(),
        species_backend="disabled",
        warmup_on_start=False,
        max_frame_rate=30.0,
        tracker_backend="motion",
        track_confirm_hits=3,
        species_live_occurrence_enabled=False,
    )
    results = []
    with TestClient(create_app(settings)) as client:
        for row in rows:
            body = (manifest.parent / row["body"]).read_bytes()
            assert hashlib.sha256(body).hexdigest() == row["bodySha256"]
            message = BytesParser(policy=policy.default).parsebytes(
                ("Content-Type: " + row["contentType"] + "\r\nMIME-Version: 1.0\r\n\r\n").encode() + body
            )
            fields, jpeg = {}, b""
            for part in message.iter_parts():
                name = part.get_param("name", header="Content-Disposition")
                if name == "frame":
                    jpeg = part.get_payload(decode=True)
                else:
                    fields[name] = part.get_content().strip()
            assert jpeg
            image = Image.open(BytesIO(jpeg))
            assert image.size == (row["width"], row["height"])
            session = client.post("/api/v1/vision/sessions", json={}).json()
            path = "/api/v1/vision/sessions/" + session["session_id"]
            frames = []
            with client.websocket_connect(session["websocket_path"]) as ws:
                started = ws.receive_json()
                assert started["type"] == "vision.session.started"
                for hit in range(3):
                    # Same JPEG repeated to exercise tentative -> confirmed tracking.
                    # Only the request ID is renewed; camera pixels stay byte-exact.
                    frame_id = row["id"] + "-" + str(hit)
                    sent = body.replace(fields["frame_id"].encode() + b"\r\n", frame_id.encode() + b"\r\n", 1)
                    reply = client.post(
                        path + "/frames", content=sent, headers={"Content-Type": row["contentType"]}
                    )
                    assert reply.status_code == 202, (row["id"], reply.status_code, reply.text)
                    event = ws.receive_json()
                    assert event["type"] == "vision.frame.result", event
                    assert event["frame_id"] == frame_id
                    frames.append(event)
                    time.sleep(0.04)
            client.delete(path)
            tracks = frames[-1]["tracks"]
            results.append(
                {
                    "id": row["id"],
                    "source": row["source"],
                    "transformation": row["transformation"],
                    "expectedBirds": row["expectedBirds"],
                    "width": row["width"],
                    "height": row["height"],
                    "jpegSha256": hashlib.sha256(jpeg).hexdigest(),
                    "jpegBytes": len(jpeg),
                    "confirmedBirds": sum(
                        t["state"] == "confirmed" and t["visibility"] == "detected" for t in tracks
                    ),
                    "events": frames,
                }
            )
            print(row["id"], results[-1]["confirmedBirds"], "confirmed", flush=True)
    report = {
        "version": "0.4.98",
        "scope": (
            "Exact client JPEGs, actual FastAPI live API/WebSocket and CPU YOLO detector; "
            "species explicitly disabled. Small diagnostic set, not general accuracy or native acceptance."
        ),
        "weightsSha256": hashlib.sha256(weights.read_bytes()).hexdigest(),
        "weightsSource": "https://github.com/ultralytics/assets/releases/download/v8.4.0/yolo11n.pt",
        "settings": {
            "device": "cpu",
            "detector": "yolo11n",
            "imageSize": 640,
            "confidence": 0.25,
            "trackingLow": 0.1,
            "species": "disabled",
            "highResolution": False,
        },
        "cases": len(results),
        "frames": len(results) * 3,
        "rows": results,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--weights", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    evaluate(args.manifest, args.weights, args.out)
