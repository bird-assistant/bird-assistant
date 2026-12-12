from __future__ import annotations

import sys
import time
from datetime import UTC, datetime, timedelta
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient
from PIL import Image

import bird_vision.inference.pipeline as pipeline_module
from bird_business.photo_gateway import merge_subjects
from bird_vision.app import create_app
from bird_vision.config import Settings
from bird_vision.domain import (
    Box,
    DetectorOutput,
    FrameJob,
    RawDetection,
    SpeciesCandidate,
    SpeciesPrediction,
)
from bird_vision.inference.crops import crop_bird_square
from bird_vision.inference.detectors import MockDetector
from bird_vision.inference.pipeline import VisionPipeline
from bird_vision.inference.species import BioClipSpeciesProvider, MockSpeciesProvider
from bird_vision.tracking import ByteTrackAdapter


def test_crop_bird_square_preserves_head_and_tail_and_pads_edges() -> None:
    image = Image.new("RGB", (400, 400), (20, 40, 60))
    # Paint distinctive head (top) and tail (bottom) pixels on a tall narrow bird.
    for x in range(185, 215):
        for y in range(100, 120):
            image.putpixel((x, y), (250, 10, 10))
        for y in range(220, 240):
            image.putpixel((x, y), (10, 250, 10))

    tall_box = Box(185, 100, 215, 240)  # 30x140 (short_side < 80 -> richer padding)
    with crop_bird_square(image, tall_box, padding_ratio=0.15) as crop:
        assert crop.width == crop.height
        assert crop.width >= int(140 * 1.44)
        colors = {color for _, color in (crop.getcolors(maxcolors=256 * 256) or [])}
        assert (250, 10, 10) in colors
        assert (10, 250, 10) in colors

    # Bird touching top-left border must still yield a centered square with non-black mean fill.
    edge_image = Image.new("RGB", (200, 200), (120, 150, 90))
    with crop_bird_square(edge_image, Box(0, 0, 100, 30), padding_ratio=0.15) as edge_crop:
        assert edge_crop.width == edge_crop.height
        assert edge_crop.getpixel((0, 0)) == (120, 150, 90)


def test_bioclip_multi_view_tta_averages_views_for_normal_and_lowres_crops(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    torch = pytest.importorskip("torch")
    snapshot = tmp_path / "bioclip"
    snapshot.mkdir()
    (snapshot / "open_clip_config.json").write_text('{"model_cfg": {}}', encoding="utf-8")
    (snapshot / "open_clip_model.safetensors").write_bytes(b"weights")
    catalog = tmp_path / "species.csv"
    catalog.write_text("species_id,scientific_name\na,Avis alpha\nb,Avis beta\n", encoding="utf-8")

    batch_sizes: list[int] = []
    model = Mock()
    model.to.return_value = model
    model.eval.return_value = model
    model.encode_text.side_effect = lambda tokens: torch.tensor([[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]])[
        : len(tokens)
    ]

    def fake_encode_image(batch):
        batch_sizes.append(len(batch))
        # First view slightly noisy toward B; mirror/tighter views strongly favor A.
        rows = [[0.6, 0.8, 0.0] if index == 0 else [0.98, 0.2, 0.0] for index in range(len(batch))]
        return torch.tensor(rows, dtype=torch.float32)

    model.encode_image.side_effect = fake_encode_image
    open_clip = SimpleNamespace(
        create_model_and_transforms=Mock(return_value=(model, None, lambda img: torch.ones(3, 4, 4))),
        get_tokenizer=Mock(return_value=lambda prompts: torch.ones(len(prompts), 2, dtype=torch.int64)),
    )
    monkeypatch.setitem(sys.modules, "open_clip", open_clip)

    provider = BioClipSpeciesProvider(
        Settings(
            environment="test",
            species_backend="bioclip",
            bioclip_model=f"local-dir:{snapshot}",
            species_catalog_path=catalog,
            species_text_cache_dir=tmp_path / "cache",
            species_warmup_on_start=False,
            species_tta_mode="on",
            device="cpu",
        )
    )
    provider.load()
    try:
        # 200x200 -> 2 views (orig + horizontal mirror)
        large_pred = provider.classify([Image.new("RGB", (200, 200))], top_k=2)[0]
        assert batch_sizes[-1] == 2
        assert large_pred.candidates[0].species_id == "a"
        assert provider.metadata()["tta_enabled"] is True

        # 64x64 (<128) -> 3 views (orig + mirror + tighter crop)
        small_pred = provider.classify([Image.new("RGB", (64, 64))], top_k=2)[0]
        assert batch_sizes[-1] == 3
        assert small_pred.candidates[0].species_id == "a"

        # Auto mode on CPU uses 1 view to protect CPU fallback latency
        provider.settings.species_tta_mode = "auto"
        assert provider.metadata()["tta_enabled"] is False
        provider.classify([Image.new("RGB", (64, 64))], top_k=2)
        assert batch_sizes[-1] == 1
    finally:
        provider.close()


def test_bytetrack_reassociates_sparse_moving_small_bird_and_rejects_far_jump() -> None:
    pytest.importorskip("ultralytics")
    pytest.importorskip("lap")
    tracker = ByteTrackAdapter(
        iou_threshold=0.3,
        max_missed_frames=5,
        high_confidence=0.25,
        low_confidence=0.1,
        center_distance_threshold=1.5,
        frame_rate=5,
    )
    now = datetime.now(UTC)
    # 40x40 small bird moving 42px per frame -> IoU is 0.0, but center distance is 0.74 <= 1.50.
    ids = []
    for index in range(4):
        x = 50 + index * 42
        tracks = tracker.update(
            (RawDetection(Box(x, 100, x + 40, 140), 0.65),),
            now + timedelta(seconds=index),
        )
        present = [t for t in tracks if t.missed_frames == 0]
        assert len(present) == 1
        assert len(tracks) == 1  # No duplicate ghost lost track left behind
        ids.append(present[0].track_id)
        assert present[0].hits == index + 1
    assert len(set(ids)) == 1

    # Sudden jump > 1.5x diagonal must start a brand-new tentative track instead of hijacking identity.
    jumped = tracker.update(
        (RawDetection(Box(600, 400, 640, 440), 0.75),),
        now + timedelta(seconds=5),
    )
    present = [t for t in jumped if t.missed_frames == 0]
    assert len(present) == 1
    assert present[0].track_id != ids[0]
    assert present[0].hits == 1


def test_live_roi_redetection_recovers_missed_small_bird(test_settings) -> None:
    class SmallBirdRoiDetector(MockDetector):
        backend = "ultralytics-yolo"

        def __init__(self) -> None:
            super().__init__()
            self.calls: list[tuple[int, int]] = []

        def predict(self, image: Image.Image) -> DetectorOutput:
            self.calls.append(image.size)
            if image.size == (1280, 720):
                # Frame 1 finds the small 48x48 bird; Frame 2 misses it on full frame.
                if len(self.calls) == 1:
                    return DetectorOutput((RawDetection(Box(600, 320, 648, 368), 0.55),), inference_ms=5.0)
                return DetectorOutput((), inference_ms=5.0)
            # Zoomed ROI pass detects the small bird near center of ROI!
            cx, cy = image.width / 2.0, image.height / 2.0
            return DetectorOutput(
                (RawDetection(Box(cx - 24, cy - 24, cx + 24, cy + 24), 0.42),),
                inference_ms=3.0,
            )

    settings = test_settings.model_copy(
        update={"live_small_track_roi_redetection": True, "species_backend": "disabled"}
    )
    detector = SmallBirdRoiDetector()
    detector.load()
    pipeline = VisionPipeline(settings, detector, MockSpeciesProvider())
    tracker = pipeline.new_tracker()
    frame = Image.new("RGB", (1280, 720), (80, 100, 70))
    now = datetime.now(UTC)

    first = pipeline.process(
        session_id="vs_roi",
        job=FrameJob("f1", frame, now, now, time.monotonic()),
        tracker=tracker,
        queue_ms=0.0,
        decode_ms=0.0,
    )
    assert len(detector.calls) == 1
    assert first.tracks[0].visibility == "detected"

    second = pipeline.process(
        session_id="vs_roi",
        job=FrameJob("f2", frame, now + timedelta(seconds=1), now + timedelta(seconds=1), time.monotonic()),
        tracker=tracker,
        queue_ms=0.0,
        decode_ms=0.0,
    )
    assert len(detector.calls) == 3  # Frame 1 full frame + Frame 2 full frame + 1 zoomed ROI recovery pass
    assert detector.calls[2][0] == detector.calls[2][1] < 1280
    assert len(second.tracks) == 1
    assert second.tracks[0].track_id == first.tracks[0].track_id
    assert second.tracks[0].visibility == "detected"
    assert second.tracks[0].hits == 2

    # Once a small bird truly leaves (missed_frames > 1), ROI redetection must stop running extra YOLO passes.
    class GoneDetector(SmallBirdRoiDetector):
        def predict(self, image: Image.Image) -> DetectorOutput:
            self.calls.append(image.size)
            return DetectorOutput((), inference_ms=5.0)

    pipeline.detector = GoneDetector()
    pipeline.detector.load()
    for step in range(4):
        pipeline.process(
            session_id="vs_roi",
            job=FrameJob(
                f"gone-{step}",
                frame,
                now + timedelta(seconds=2 + step),
                now + timedelta(seconds=2 + step),
                time.monotonic(),
            ),
            tracker=tracker,
            queue_ms=0.0,
            decode_ms=0.0,
        )
    roi_calls = [size for size in pipeline.detector.calls if size != (1280, 720)]
    assert len(roi_calls) == 2  # Only missed_frames 0 and 1; frames 2 and 3 do zero ROI passes.


def test_tentative_best_crop_retained_and_lowres_consensus_stabilizes(
    test_settings, monkeypatch: pytest.MonkeyPatch
) -> None:
    captured_crops: list[Image.Image] = []

    class BorderlineLowResSpecies(MockSpeciesProvider):
        backend = "open-clip"

        def classify(self, images, top_k, region_code=None, context=None):
            captured_crops.extend(img.copy() for img in images)
            a = SpeciesCandidate("a", "Avis alpha", "甲鸟", "Alpha", 0.55, similarity=0.66)
            b = SpeciesCandidate("b", "Avis beta", "乙鸟", "Beta", 0.45, similarity=0.653)
            # Borderline margin 0.007 (< 0.01): single frame unknown, 3 consistent frames accepted.
            return [
                SpeciesPrediction(
                    candidates=(a, b),
                    accepted=False,
                    reason="ambiguous_candidates",
                    top_similarity=0.66,
                    margin=0.007,
                    candidate_count=200,
                    region_code="CN",
                    catalog_version="v2026",
                )
                for _ in images
            ]

    class SmallVaryingDetector(MockDetector):
        def __init__(self) -> None:
            super().__init__()
            self.step = 0

        def predict(self, image: Image.Image) -> DetectorOutput:
            self.step += 1
            # Small 38x38 bird; frame 1 has higher detection score (0.62), frame 3 dips to 0.36.
            score = 0.62 if self.step == 1 else (0.48 if self.step == 2 else 0.36)
            return DetectorOutput((RawDetection(Box(100, 100, 138, 138), score),), inference_ms=1.0)

    settings = test_settings.model_copy(
        update={
            "track_confirm_hits": 3,
            "min_recognizable_side_px": 64,
            "live_small_subject_min_side_px": 32,
            "classification_cooldown_seconds": 5.0,
            "species_min_similarity": 0.20,
            "species_min_margin": 0.01,
        }
    )
    detector = SmallVaryingDetector()
    detector.load()
    species = BorderlineLowResSpecies()
    species.load()
    pipeline = VisionPipeline(settings, detector, species)
    tracker = pipeline.new_tracker()

    # Frame 1 sharp (high contrast checkerboard), Frames 2..5 uniform (blurry).
    sharp = Image.new("RGB", (320, 240), (40, 40, 40))
    for y in range(100, 138):
        for x in range(100, 138):
            if (x + y) % 2 == 0:
                sharp.putpixel((x, y), (240, 240, 240))
    blurry = Image.new("RGB", (320, 240), (120, 120, 120))

    # Clocks: 0/1/2 (1st -> unknown), 3.6 (1.5s retry -> 2nd), 5.2 (3rd -> consensus).
    clocks = iter((0.0, 1.0, 2.0, 3.6, 5.2))
    monkeypatch.setattr(pipeline_module.time, "monotonic", lambda: next(clocks))
    now = datetime.now(UTC)

    results = []
    for idx, img in enumerate((sharp, blurry, blurry, blurry, blurry)):
        results.append(
            pipeline.process(
                session_id="vs_lowres",
                job=FrameJob(f"f{idx}", img, now, now, 0.0),
                tracker=tracker,
                queue_ms=0.0,
                decode_ms=0.0,
            )
        )

    # First classification on hit #3 received sharp frame 1 crop (non-uniform pixels)!
    assert len(captured_crops) == 3
    extrema = captured_crops[0].convert("L").getextrema()
    assert extrema[1] - extrema[0] > 100
    for crop in captured_crops:
        crop.close()

    # Frame 3 & 4 stayed unknown; Frame 5 reached 3 consistent borderline observations -> consensus accepted!
    assert results[2].tracks[0].species.state == "unknown"
    assert results[3].tracks[0].species.state == "unknown"
    assert results[4].tracks[0].species.state == "candidate"
    assert results[4].tracks[0].species.decision is not None
    assert results[4].tracks[0].species.decision.reason == "accepted_by_consensus"


def test_single_photo_lowres_800x600_tiles_when_full_frame_misses() -> None:
    app = create_app(
        Settings(
            environment="test",
            detector_backend="mock",
            species_backend="mock",
            device="cpu",
            allow_anonymous=True,
            model_image_size=640,
            detection_high_resolution_enabled=True,
            detection_high_resolution_image_size=1280,
        )
    )
    sizes: list[tuple[int, int]] = []
    responses = iter([(), (), (RawDetection(Box(40, 40, 84, 84), 0.78),), (), ()])

    def predict(image: Image.Image) -> DetectorOutput:
        sizes.append(image.size)
        return DetectorOutput(next(responses))

    with TestClient(app) as client:
        client.app.state.detector.predict = predict
        buf = BytesIO()
        Image.new("RGB", (800, 600), (100, 120, 90)).save(buf, format="JPEG")
        res = client.post(
            "/api/v1/vision/analyses",
            files={"image": ("small.jpg", buf.getvalue(), "image/jpeg")},
        )

    assert res.status_code == 200
    body = res.json()
    assert sizes[0] == (800, 600)
    assert len(sizes) == 5  # Full frame + 4 overlapping zoomed tiles
    assert body["state"] == "candidate"
    assert len(body["subjects"]) == 1


def test_photo_gateway_merge_subjects_keeps_unmatched_dongniao_small_bird() -> None:
    local = [
        {
            "rank": 1,
            "state": "candidate",
            "bbox": {"x1": 0.05, "y1": 0.1, "x2": 0.35, "y2": 0.5},
            "candidates": [{"species_id": "a"}],
        }
    ]
    external = [
        {
            "rank": 1,
            "state": "candidate",
            "bbox": {"x1": 0.7, "y1": 0.6, "x2": 0.85, "y2": 0.78},
            "candidates": [{"species_id": "b", "score_type": "dongniao_confidence", "score": 0.91}],
        }
    ]
    merged = merge_subjects(local, external)
    assert len(merged) == 2
    assert merged[0]["rank"] == 1 and merged[0]["candidates"][0]["species_id"] == "a"
    assert merged[1]["rank"] == 2 and merged[1]["candidates"][0]["species_id"] == "b"


def test_panorama_padding_is_bounded_before_allocation(monkeypatch: pytest.MonkeyPatch) -> None:
    image = Image.new("RGB", (4096, 80), "black")
    image.paste("red", (1920, 0, 2176, 80))
    allocate = Image.new
    sizes = []

    def record_size(mode, size, *args, **kwargs):
        sizes.append(size)
        return allocate(mode, size, *args, **kwargs)

    monkeypatch.setattr(Image, "new", record_size)
    with crop_bird_square(image, Box(0, 10, 4096, 70), max_side_px=512) as result:
        assert result.size == (512, 512)
        assert result.getpixel((256, 256))[0] > 200
        assert result.getpixel((256, 0))[0] < 60
    assert all(max(size) <= 512 for size in sizes), sizes
