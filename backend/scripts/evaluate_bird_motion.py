"""Separate natural-motion detector presence, tracking and transport diagnostics.

Consumes production-client multipart bodies. The real CPU detector runs once
per frame through HTTP/WebSocket; its exact raw detections also feed a retained
adapter source file as an offline comparison. Species is disabled.
DAVIS foreground masks are not exhaustive labels for every background bird.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import logging
import sys
from collections import defaultdict
from datetime import UTC, datetime, timedelta
from email import policy
from email.parser import BytesParser
from pathlib import Path

import torch
from fastapi.testclient import TestClient

from bird_vision.app import create_app
from bird_vision.config import Settings
from bird_vision.domain import Box
from bird_vision.tracking import intersection_over_union


def matches(expected: list[dict], candidates: list[dict]) -> dict[int, int]:
    """One-to-one foreground-box diagnostic at IoU >= 0.30, not DAVIS scoring."""
    pairs = sorted(
        [
            (intersection_over_union(Box(**target["box"]), Box(**candidate["box"])), i, j)
            for i, target in enumerate(expected)
            for j, candidate in enumerate(candidates)
        ],
        reverse=True,
    )
    result: dict[int, int] = {}
    used: set[int] = set()
    for score, i, j in pairs:
        if score >= 0.3 and i not in result and j not in used:
            result[i] = j
            used.add(j)
    return result


def evaluate(manifest: Path, weights: Path, retained_source: Path, output: Path) -> None:
    torch.set_num_threads(2)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    rows = json.loads(manifest.read_text())["rows"]
    spec = importlib.util.spec_from_file_location("retained_motion_tracking", retained_source)
    assert spec and spec.loader
    old = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = old
    spec.loader.exec_module(old)
    groups: dict[tuple, list] = defaultdict(list)
    for row in rows:
        groups[(row["sequence"], row["maxSide"])].append(row)
    settings = Settings(
        environment="test",
        detector_backend="yolo",
        tracker_backend="bytetrack",
        model_path=weights.resolve(),
        species_backend="disabled",
        device="cpu",
        warmup_on_start=False,
        max_frame_rate=30,
        species_live_occurrence_enabled=False,
    )
    app = create_app(settings)
    results = []
    with TestClient(app) as client:
        raw_outputs = []
        predict = app.state.detector.predict

        def observed_predict(image):
            result = predict(image)
            raw_outputs.append(result.detections)
            return result

        app.state.detector.predict = observed_predict
        for (sequence, side), frames in groups.items():
            retained = old.ByteTrackAdapter(
                iou_threshold=settings.track_iou_threshold,
                max_missed_frames=settings.track_max_missed_frames,
                high_confidence=settings.track_high_confidence,
                low_confidence=settings.track_low_confidence,
                frame_rate=settings.max_frame_rate,
            )
            session = client.post("/api/v1/vision/sessions", json={}).json()
            path = "/api/v1/vision/sessions/" + session["session_id"]
            series = []
            with client.websocket_connect(session["websocket_path"]) as socket:
                assert socket.receive_json()["type"] == "vision.session.started"
                for index, row in enumerate(sorted(frames, key=lambda item: item["frameIndex"])):
                    body = (manifest.parent / row["body"]).read_bytes()
                    assert hashlib.sha256(body).hexdigest() == row["bodySha256"]
                    message = BytesParser(policy=policy.default).parsebytes(
                        ("Content-Type: " + row["contentType"] + "\r\n\r\n").encode() + body
                    )
                    fields = {
                        part.get_param("name", header="Content-Disposition"): part
                        for part in message.iter_parts()
                    }
                    old_id = fields["frame_id"].get_content().strip()
                    old_stamp = fields["captured_at"].get_content().strip()
                    frame_id = "motion-" + str(index)
                    stamp = datetime.now(UTC) - timedelta(milliseconds=100)
                    body = body.replace((old_id + "\r\n").encode(), (frame_id + "\r\n").encode(), 1)
                    body = body.replace(
                        (old_stamp + "\r\n").encode(), (stamp.isoformat() + "\r\n").encode(), 1
                    )
                    count = len(raw_outputs)
                    response = client.post(
                        path + "/frames", content=body, headers={"Content-Type": row["contentType"]}
                    )
                    assert response.status_code == 202, response.text
                    event = socket.receive_json()
                    assert event["type"] == "vision.frame.result" and event["frame_id"] == frame_id, event
                    assert len(raw_outputs) == count + 1
                    raw = raw_outputs[-1]
                    jpeg = fields["frame"].get_payload(decode=True)
                    width, height = event["image_width"], event["image_height"]
                    detections = [
                        {
                            "box": dict(
                                zip(("x1", "y1", "x2", "y2"), item.box.normalized(width, height), strict=True)
                            ),
                            "score": item.score,
                        }
                        for item in raw
                    ]
                    old_tracks = retained.update(raw, stamp)
                    before = [
                        {
                            "id": item.track_id,
                            "missed": item.missed_frames,
                            "box": dict(
                                zip(("x1", "y1", "x2", "y2"), item.box.normalized(width, height), strict=True)
                            ),
                        }
                        for item in old_tracks
                    ]
                    after = [
                        {
                            "id": item["track_id"],
                            "box": item["bbox"],
                            "missed": item["visibility"] != "detected",
                        }
                        for item in event["tracks"]
                    ]
                    current = [item for item in after if not item["missed"]]
                    previous = [item for item in before if not item["missed"]]
                    expected = row["expected"]
                    high = [item for item in detections if item["score"] >= settings.track_high_confidence]
                    series.append(
                        {
                            "id": row["id"],
                            "datasetFrame": row["datasetFrame"],
                            "expected": expected,
                            "jpegSha256": hashlib.sha256(jpeg).hexdigest(),
                            "raw": detections,
                            "before": before,
                            "after": after,
                            "event": event,
                            "metrics": {
                                "foregroundObjects": len(expected),
                                "rawLowMatched": len(matches(expected, detections)),
                                "rawHighMatched": len(matches(expected, high)),
                                "beforeMatched": len(matches(expected, previous)),
                                "afterMatched": len(matches(expected, current)),
                                "beforeLost": sum(bool(item["missed"]) for item in before),
                                "afterLost": sum(bool(item["missed"]) for item in after),
                                "beforeIds": {
                                    expected[i]["id"]: previous[j]["id"]
                                    for i, j in matches(expected, previous).items()
                                },
                                "afterIds": {
                                    expected[i]["id"]: current[j]["id"]
                                    for i, j in matches(expected, current).items()
                                },
                            },
                        }
                    )
            retained.clear()
            client.delete(path)
            sums = {
                key: sum(frame["metrics"][key] for frame in series)
                for key in (
                    "foregroundObjects",
                    "rawLowMatched",
                    "rawHighMatched",
                    "beforeMatched",
                    "afterMatched",
                    "beforeLost",
                    "afterLost",
                )
            }
            for label in ("before", "after"):
                identities = {}
                changes = 0
                for frame in series:
                    for target, identity in frame["metrics"][label + "Ids"].items():
                        if target in identities and identities[target] != identity:
                            changes += 1
                        identities[target] = identity
                sums[label + "IdChanges"] = changes
            results.append({"sequence": sequence, "maxSide": side, "frames": series, "summary": sums})
            print(sequence, side, len(series), json.dumps(sums), flush=True)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        json.dumps(
            {
                "version": "0.4.100",
                "weightsSha256": hashlib.sha256(weights.read_bytes()).hexdigest(),
                "scope": (
                    "Actual CPU detector + HTTP/WebSocket; "
                    "retained adapter source is an offline same-detection comparator"
                ),
                "retainedSourceSha256": hashlib.sha256(retained_source.read_bytes()).hexdigest(),
                "species": "disabled",
                "native": False,
                "hosted": False,
                "matching": (
                    "Greedy one-to-one foreground box IoU >= 0.30; "
                    "not official DAVIS metrics or exhaustive false positives"
                ),
                "cadence": (
                    "Dataset frames sampled at strides 5/12; original timestamps unknown; "
                    "requests timestamped at replay"
                ),
                "modelSettings": {
                    "highConfidence": settings.track_high_confidence,
                    "lowConfidence": settings.track_low_confidence,
                    "iou": settings.track_iou_threshold,
                },
                "results": results,
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--weights", type=Path, required=True)
    parser.add_argument("--before", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    evaluate(args.manifest, args.weights, args.before, args.out)
