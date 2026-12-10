from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from bird_vision.domain import Box, RawDetection
from bird_vision.tracking import ByteTrackAdapter


def adapter() -> ByteTrackAdapter:
    pytest.importorskip("ultralytics")
    pytest.importorskip("lap")
    return ByteTrackAdapter(
        iou_threshold=0.3,
        max_missed_frames=5,
        high_confidence=0.25,
        low_confidence=0.1,
        frame_rate=5,
    )


def test_current_high_detection_is_tentative_while_an_older_target_is_really_lost() -> None:
    tracker = adapter()
    now = datetime.now(UTC)
    original = tracker.update((RawDetection(Box(0, 0, 20, 20), 0.8),), now)[0]
    tracks = tracker.update((RawDetection(Box(100, 0, 120, 20), 0.8),), now + timedelta(seconds=1))
    present = [track for track in tracks if not track.missed_frames]
    assert len(present) == 1
    assert present[0].box == Box(100, 0, 120, 20)
    assert present[0].track_id != original.track_id
    assert present[0].hits == 1
    assert present[0].species_candidates == ()
    assert original.missed_frames == 1
    current_id = present[0].track_id
    matched = tracker.update((RawDetection(Box(101, 0, 121, 20), 0.8),), now + timedelta(seconds=2))
    assert next(track for track in matched if not track.missed_frames).track_id == current_id


def test_natural_flight_detection_transcript_keeps_each_present_bird_visible_without_claiming_identity() -> (
    None
):
    fixture = json.loads(
        (Path(__file__).parent / "fixtures/mallard-flight-detections-04100.json").read_text()
    )
    tracker = adapter()
    now = datetime.now(UTC)
    for index, frame in enumerate(fixture["frames"]):
        detections = tuple(RawDetection(Box(**row["box"]), row["score"]) for row in frame["detections"])
        tracks = tracker.update(detections, now + timedelta(seconds=index))
        assert any(not track.missed_frames for track in tracks), frame["datasetFrame"]
        assert all(not track.species_candidates for track in tracks)


def test_an_unconfirmed_target_does_not_turn_a_low_score_or_empty_frame_into_a_detection() -> None:
    tracker = adapter()
    now = datetime.now(UTC)
    tracker.update((RawDetection(Box(0, 0, 20, 20), 0.8),), now)
    observed = tracker.update((RawDetection(Box(100, 0, 120, 20), 0.8),), now + timedelta(seconds=1))
    provisional_id = next(track.track_id for track in observed if not track.missed_frames)
    for index, detections in enumerate([(), (RawDetection(Box(200, 0, 220, 20), 0.2),)]):
        tracks = tracker.update(detections, now + timedelta(seconds=index + 2))
        assert not any(not track.missed_frames for track in tracks)
        assert provisional_id not in {track.track_id for track in tracks}
