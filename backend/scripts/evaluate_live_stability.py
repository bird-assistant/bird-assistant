"""Compare retained and current tracking over exact client JPEGs via the live API.

Use licensed, labelled moving-input diagnostics. Species is disabled. No native,
hosted, general accuracy or natural bird-motion acceptance is implied.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import sys
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from email import policy
from email.parser import BytesParser
from pathlib import Path

from fastapi.testclient import TestClient

import bird_vision.tracking as tracking
from bird_vision.app import create_app
from bird_vision.config import Settings


def evaluate(manifest: Path, weights: Path, before: Path, output: Path) -> None:
    rows = json.loads(manifest.read_text())["rows"]
    groups = defaultdict(list)
    for row in rows:
        groups[(row["sequence"], row["maxSide"])].append(row)
    spec = importlib.util.spec_from_file_location("retained_tracking", before)
    assert spec and spec.loader
    old = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = old
    spec.loader.exec_module(old)
    current = tracking.ByteTrackAdapter
    results = {}
    try:
        for label, adapter in [("before", old.ByteTrackAdapter), ("after", current)]:
            tracking.ByteTrackAdapter = adapter
            settings = Settings(
                environment="test",
                detector_backend="yolo",
                model_path=weights.resolve(),
                tracker_backend="bytetrack",
                species_backend="disabled",
                device="cpu",
                warmup_on_start=False,
                max_frame_rate=30,
                species_live_occurrence_enabled=False,
            )
            summaries = []
            with TestClient(create_app(settings)) as client:
                for (sequence, side), sequence_rows in groups.items():
                    session = client.post("/api/v1/vision/sessions", json={}).json()
                    url = "/api/v1/vision/sessions/" + session["session_id"]
                    frames = []
                    with client.websocket_connect(session["websocket_path"]) as socket:
                        assert socket.receive_json()["type"] == "vision.session.started"
                        for index, row in enumerate(sorted(sequence_rows, key=lambda r: r["frameIndex"])):
                            body = (manifest.parent / row["body"]).read_bytes()
                            assert hashlib.sha256(body).hexdigest() == row["bodySha256"]
                            message = BytesParser(policy=policy.default).parsebytes(
                                ("Content-Type: " + row["contentType"] + "\r\n\r\n").encode() + body
                            )
                            fields = {
                                part.get_param("name", header="Content-Disposition"): part
                                for part in message.iter_parts()
                            }
                            jpeg = fields["frame"].get_payload(decode=True)
                            old_id = fields["frame_id"].get_content().strip()
                            frame_id = "diagnostic-" + str(index)
                            body = body.replace((old_id + "\r\n").encode(), (frame_id + "\r\n").encode(), 1)
                            stamp = fields["captured_at"].get_content().strip()
                            now = (datetime.now(UTC) - timedelta(seconds=1)).isoformat()
                            body = body.replace((stamp + "\r\n").encode(), (now + "\r\n").encode(), 1)
                            sent = client.post(
                                url + "/frames", content=body, headers={"Content-Type": row["contentType"]}
                            )
                            assert sent.status_code == 202, sent.text
                            event = socket.receive_json()
                            assert event["type"] == "vision.frame.result" and event["frame_id"] == frame_id
                            tracks = event["tracks"]
                            frames.append(
                                {
                                    "id": row["id"],
                                    "jpegSha256": hashlib.sha256(jpeg).hexdigest(),
                                    "detected": sum(t["visibility"] == "detected" for t in tracks),
                                    "lost": sum(t["visibility"] == "temporarily_lost" for t in tracks),
                                    "tracks": tracks,
                                }
                            )
                    client.delete(url)
                    summaries.append(
                        {
                            "sequence": sequence,
                            "maxSide": side,
                            "frames": frames,
                            "detectedFrames": sum(f["detected"] > 0 for f in frames),
                            "lostPredictions": sum(f["lost"] for f in frames),
                        }
                    )
                    print(
                        label, sequence, side, summaries[-1]["detectedFrames"], "detected frames", flush=True
                    )
            results[label] = summaries
    finally:
        tracking.ByteTrackAdapter = current
    report = {
        "version": "0.4.99",
        "settings": {
            "device": "cpu",
            "detector": "yolo11n",
            "species": "disabled",
            "highConfidence": 0.25,
            "lowConfidence": 0.1,
            "iou": 0.3,
        },
        "scope": (
            "Actual CPU detector and live API/WebSocket; labelled controlled photo pans, "
            "not native/hosted or general accuracy"
        ),
        "weightsSha256": hashlib.sha256(weights.read_bytes()).hexdigest(),
        "results": results,
    }
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--weights", type=Path, required=True)
    parser.add_argument("--before", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    evaluate(args.manifest, args.weights, args.before, args.out)
