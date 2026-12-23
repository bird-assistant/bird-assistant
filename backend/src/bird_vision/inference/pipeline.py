from __future__ import annotations

import time
import uuid
from dataclasses import replace
from datetime import UTC, datetime

from PIL import Image, ImageFilter, ImageStat

from bird_vision.config import Settings
from bird_vision.domain import (
    Box,
    CropMemoryBudget,
    FrameJob,
    RawDetection,
    SpeciesCandidate,
    SpeciesPrediction,
    Track,
)
from bird_vision.inference.crops import crop_bird_square
from bird_vision.inference.detectors import Detector
from bird_vision.inference.species import SpeciesProvider
from bird_vision.schemas import (
    FrameResultEvent,
    NormalizedBox,
    ObservationContextResponse,
    SpeciesCandidateResponse,
    SpeciesDecisionResponse,
    SpeciesResultResponse,
    TimingResponse,
    TrackResponse,
)
from bird_vision.tracking import TrackManager, build_tracker, intersection_over_union


class VisionPipeline:
    def __init__(self, settings: Settings, detector: Detector, species: SpeciesProvider) -> None:
        self.settings = settings
        self.detector = detector
        self.species = species
        self.crop_budget = CropMemoryBudget(settings.max_saved_crop_bytes)

    def new_tracker(self) -> TrackManager:
        return build_tracker(self.settings)

    def process(
        self,
        *,
        session_id: str,
        job: FrameJob,
        tracker: TrackManager,
        queue_ms: float,
        decode_ms: float,
    ) -> FrameResultEvent:
        started = time.perf_counter()
        detector_output = self.detector.predict(job.image)
        detections, roi_ms = self._redetect_missing_small_tracks(
            job.image, detector_output.detections, tracker
        )
        observed_at = job.captured_at or job.received_at
        # Keep the highest-scoring copy of a near-identical detector box. Preserve
        # partially overlapping birds and the original order of distinct detections.
        kept: list[int] = []
        for i in sorted(range(len(detections)), key=lambda i: -detections[i].score):
            if not any(
                detections[i].class_id == detections[j].class_id
                and intersection_over_union(detections[i].box, detections[j].box) >= 0.85
                for j in kept
            ):
                kept.append(i)
        tracks = tracker.update(tuple(detections[i] for i in sorted(kept)), observed_at)

        species_started = time.perf_counter()
        classify_tracks: list[Track] = []
        crops: list[Image.Image] = []
        now_mono = time.monotonic()
        scene = self._scene_sample(job.image) if tracks else b""
        for track in tracks:
            if track.missed_frames:
                continue
            self._check_appearance(track, job.image, scene)
            track.best_detection_score = max(track.best_detection_score, track.detection_score)
            quality = self._quality(job.image, track.box, track.detection_score)
            track.best_quality = max(track.best_quality, quality)
            crop_eligible = track.box.short_side >= self.settings.live_small_subject_min_side_px
            if (
                self.species.backend != "disabled"
                and crop_eligible
                and (quality >= track.pending_best_quality or track.pending_best_crop is None)
            ):
                track.save_best_crop(self._crop(job.image, track.box), quality, self.crop_budget)
            if self._should_classify(track, quality, now_mono) and track.pending_best_crop is not None:
                crops.append(track.pending_best_crop)
                classify_tracks.append(track)

        if crops and self.species.backend != "disabled":
            try:
                predictions = self.species.classify(
                    crops,
                    self.settings.species_top_k,
                    region_code=job.region_code,
                    context=job.observation_context,
                )
                # A slow classification can otherwise consume the entire retry
                # interval and leave no frame available to display its result.
                classified_at = time.monotonic()
                for track, prediction in zip(classify_tracks, predictions, strict=True):
                    self._reset_species_evidence_for_context_change(track, prediction)
                    track.species_history.append(prediction)
                    track.species_qualities.append(max(0.01, track.pending_best_quality))
                    del track.species_history[: -self.settings.species_evidence_window]
                    del track.species_qualities[: -self.settings.species_evidence_window]
                    aggregate = self._aggregate_predictions(track.species_history, track.species_qualities)
                    track.species_prediction = self._stabilize_prediction(track, aggregate)
                    track.species_candidates = track.species_prediction.candidates
                    track.species_model = self.species.name
                    track.last_classified_quality = track.pending_best_quality
                    track.last_classified_monotonic = classified_at
            finally:
                # Classification consumes crops synchronously. Do not retain an
                # image after an attempt, including when classification fails.
                for track in classify_tracks:
                    track.release_best_crop()
        species_ms = (time.perf_counter() - species_started) * 1000

        width, height = job.image.size
        responses = [self._track_response(track, width, height) for track in tracks]
        total_ms = (time.perf_counter() - started) * 1000 + queue_ms + decode_ms
        return FrameResultEvent(
            event_id=f"evt_{uuid.uuid4().hex}",
            occurred_at=datetime.now(UTC),
            session_id=session_id,
            frame_id=job.frame_id,
            captured_at=job.captured_at,
            observation_context=ObservationContextResponse.model_validate(
                job.observation_context, from_attributes=True
            ),
            image_width=width,
            image_height=height,
            tracks=responses,
            timing=TimingResponse(
                queue_ms=round(queue_ms, 3),
                decode_ms=round(decode_ms, 3),
                preprocess_ms=round(detector_output.preprocess_ms, 3),
                detection_ms=round(detector_output.inference_ms + roi_ms, 3),
                postprocess_ms=round(detector_output.postprocess_ms, 3),
                species_ms=round(species_ms, 3),
                total_ms=round(total_ms, 3),
            ),
        )

    def _redetect_missing_small_tracks(
        self,
        image: Image.Image,
        detections: tuple[RawDetection, ...],
        tracker: TrackManager,
    ) -> tuple[tuple[RawDetection, ...], float]:
        if not self.settings.live_small_track_roi_redetection or self.detector.backend == "mock":
            return detections, 0.0
        existing_tracks = getattr(tracker, "_tracks", None)
        if not isinstance(existing_tracks, dict) or not existing_tracks:
            return detections, 0.0
        provisional_ids = getattr(tracker, "_provisional_ids", set())
        img_w, img_h = image.size
        max_dim = max(img_w, img_h)
        if max_dim < 360:
            return detections, 0.0

        missing_small: list[tuple[Track, Box]] = []
        for track_id, track in existing_tracks.items():
            if track_id in provisional_ids or track.box.short_side >= 96.0 or track.missed_frames > 1:
                continue
            step = track.missed_frames + 1
            predicted = Box(
                track.box.x1 + track.velocity_x * step,
                track.box.y1 + track.velocity_y * step,
                track.box.x2 + track.velocity_x * step,
                track.box.y2 + track.velocity_y * step,
            )
            pred_cx = (predicted.x1 + predicted.x2) / 2.0
            pred_cy = (predicted.y1 + predicted.y2) / 2.0
            scale = max(1.0, (predicted.width**2 + predicted.height**2) ** 0.5)
            covered = False
            for det in detections:
                if det.class_id != track.detection_class_id:
                    continue
                if intersection_over_union(predicted, det.box) >= 0.20:
                    covered = True
                    break
                det_cx = (det.box.x1 + det.box.x2) / 2.0
                det_cy = (det.box.y1 + det.box.y2) / 2.0
                if ((pred_cx - det_cx) ** 2 + (pred_cy - det_cy) ** 2) ** 0.5 / scale <= 0.75:
                    covered = True
                    break
            if not covered:
                missing_small.append((track, predicted))

        if not missing_small:
            return detections, 0.0
        missing_small.sort(
            key=lambda item: (item[0].hits, item[0].best_detection_score, item[0].detection_score),
            reverse=True,
        )
        combined = list(detections)
        roi_ms = 0.0
        detector_device = str(getattr(self.detector, "device", "cpu"))
        max_rois = 2 if detector_device.startswith("cuda") else 1
        for track, predicted in missing_small[:max_rois]:
            roi_side = int(
                min(
                    max(256.0, max(predicted.width, predicted.height) * 4.5),
                    max_dim * 0.70,
                )
            )
            if roi_side <= 0 or max_dim / roi_side < 1.4:
                continue
            roi_w = min(img_w, roi_side)
            roi_h = min(img_h, roi_side)
            center_x = (predicted.x1 + predicted.x2) / 2.0
            center_y = (predicted.y1 + predicted.y2) / 2.0
            left = max(0, min(img_w - roi_w, int(round(center_x - roi_w / 2.0))))
            top = max(0, min(img_h - roi_h, int(round(center_y - roi_h / 2.0))))
            right = left + roi_w
            bottom = top + roi_h
            if right - left < 64 or bottom - top < 64:
                continue
            started = time.perf_counter()
            with image.crop((left, top, right, bottom)) as roi:
                roi_output = self.detector.predict(roi)
            roi_ms += (time.perf_counter() - started) * 1000.0
            scale = max(1.0, (predicted.width**2 + predicted.height**2) ** 0.5)
            for det in roi_output.detections:
                if det.class_id != track.detection_class_id or det.score < self.settings.track_low_confidence:
                    continue
                projected = Box(left + det.box.x1, top + det.box.y1, left + det.box.x2, top + det.box.y2)
                det_cx = (projected.x1 + projected.x2) / 2.0
                det_cy = (projected.y1 + projected.y2) / 2.0
                dist = ((center_x - det_cx) ** 2 + (center_y - det_cy) ** 2) ** 0.5 / scale
                if (
                    intersection_over_union(predicted, projected) < 0.10
                    and dist > self.settings.track_center_distance_threshold
                ):
                    continue
                if all(
                    intersection_over_union(projected, existing.box) <= self.settings.detection_iou
                    for existing in combined
                ):
                    combined.append(replace(det, box=projected))
        return tuple(combined), roi_ms

    @staticmethod
    def _scene_sample(image: Image.Image) -> bytes:
        with image.resize((8, 8), Image.Resampling.BOX) as grid:
            return grid.convert("L").tobytes()

    @staticmethod
    def _scene_changed(previous: bytes, current: bytes) -> bool:
        # Same broad structure change as the camera's LiveSampling.compareScene.
        # Subtract the exposure shift before checking how many tiles changed.
        if not previous or len(previous) != len(current):
            return False
        delta = [new - old for old, new in zip(previous, current, strict=True)]
        shift = sum(delta) / len(delta)
        structure = [abs(value - shift) for value in delta]
        return sum(structure) >= 24 * len(delta) and sum(d >= 22 for d in structure) >= 0.3 * len(delta)

    @staticmethod
    def _check_appearance(track: Track, image: Image.Image, scene: bytes = b"") -> None:
        """Invalidate old species evidence on large visual cuts at the same coordinates."""
        box = track.box
        if box.short_side < 16:
            return
        dx, dy = box.width * 0.15, box.height * 0.15
        inner = (
            max(0, box.x1 + dx),
            max(0, box.y1 + dy),
            min(image.width, box.x2 - dx),
            min(image.height, box.y2 - dy),
        )
        if inner[0] >= inner[2] or inner[1] >= inner[3]:
            return
        with image.resize((6, 6), Image.Resampling.BOX, box=inner) as thumbnail:
            sample = thumbnail.convert("RGB").tobytes()
        previous, track.appearance_sample = track.appearance_sample, sample
        scene_cut = False
        if scene:
            scene_cut = VisionPipeline._scene_changed(track.scene_sample, scene)
            track.scene_sample = scene
        if not previous:
            return
        differences = [abs(a - b) for a, b in zip(previous, sample, strict=True)]
        # Require widespread change. A moving branch or modest exposure shift is insufficient.
        large_cut = (
            sum(differences) >= 52 * len(sample) and sum(d > 36 for d in differences) >= len(sample) // 2
        )
        # A different bird against the same foliage can have a similar luminance.
        # Compare channel differences so uniform exposure changes cancel out.
        chromatic = 0
        for i in range(0, len(sample), 3):
            delta = [sample[j] - previous[j] for j in range(i, i + 3)]
            if max(delta) - min(delta) >= 65:
                chromatic += 1
        # A moving background alone must not erase a stationary bird. When
        # the entire scene cuts, also check the mean change inside its box.
        subject_cut = scene_cut and sum(differences) >= 36 * len(sample)
        if not large_cut and chromatic < 14 and not subject_cut:
            return
        track.appearance_revision += 1
        track.release_best_crop()
        track.species_history.clear()
        track.species_qualities.clear()
        track.species_prediction = None
        track.species_model = None
        track.species_candidates = ()
        track.pending_species_id = None
        track.pending_species_hits = 0
        track.species_stability = "stable"
        track.last_classified_monotonic = None
        track.last_classified_quality = track.best_quality = track.best_detection_score = 0.0

    def _recognizable(self, track: Track) -> bool:
        effective_score = max(track.detection_score, track.best_detection_score * 0.85)
        return track.box.short_side >= self.settings.min_recognizable_side_px or (
            track.box.short_side >= self.settings.live_small_subject_min_side_px
            and track.hits >= self.settings.track_confirm_hits
            and effective_score >= max(0.35, self.settings.detection_confidence)
        )

    def _should_classify(self, track: Track, quality: float, now_mono: float) -> bool:
        if self.species.backend == "disabled":
            return False
        if track.hits < self.settings.track_confirm_hits:
            return False
        if not self._recognizable(track):
            return False
        if track.last_classified_monotonic is None:
            return True
        unknown_retry = track.species_prediction is not None and not track.species_prediction.accepted
        major_gain_ratio = 1.0 + max(0.35, self.settings.classification_min_quality_gain * 3.0)
        major_gain = (
            track.last_classified_quality > 0
            and track.pending_best_quality >= track.last_classified_quality * major_gain_ratio
        )
        cooldown = (
            min(self.settings.classification_cooldown_seconds, 1.5)
            if (unknown_retry or major_gain)
            else self.settings.classification_cooldown_seconds
        )
        if now_mono - track.last_classified_monotonic < cooldown:
            return False
        if unknown_retry:
            return True
        if now_mono - track.last_classified_monotonic >= self.settings.classification_refresh_seconds:
            return True
        required = track.last_classified_quality * (1.0 + self.settings.classification_min_quality_gain)
        return track.pending_best_quality >= required

    @staticmethod
    def _reset_species_evidence_for_context_change(track: Track, prediction: SpeciesPrediction) -> None:
        previous = track.species_history[-1] if track.species_history else track.species_prediction
        if previous is None:
            return
        previous_context = (
            previous.candidate_scope,
            previous.region_code,
            previous.location_profile_id,
            previous.observation_month,
            previous.temporal_window_months,
            previous.occurrence_dataset_version,
        )
        next_context = (
            prediction.candidate_scope,
            prediction.region_code,
            prediction.location_profile_id,
            prediction.observation_month,
            prediction.temporal_window_months,
            prediction.occurrence_dataset_version,
        )
        if previous_context == next_context:
            return
        track.species_history.clear()
        track.species_qualities.clear()
        track.species_prediction = None
        track.species_candidates = ()
        track.pending_species_id = None
        track.pending_species_hits = 0
        track.species_stability = "stable"

    def _aggregate_predictions(
        self,
        history: list[SpeciesPrediction],
        qualities: list[float] | None = None,
    ) -> SpeciesPrediction:
        """Stabilize species output with a bounded quality-weighted multi-observation consensus."""
        latest = history[-1]
        if len(history) == 1 or self.species.backend != "open-clip":
            return latest
        use_qualities = (
            qualities is not None
            and len(qualities) == len(history)
            and all(value > 0.0 for value in qualities)
        )
        mean_quality = sum(qualities) / len(qualities) if use_qualities and qualities else 1.0
        weights = [
            float(index) * (0.5 + 0.5 * (qualities[index - 1] / mean_quality))
            if use_qualities and qualities
            else float(index)
            for index in range(1, len(history) + 1)
        ]
        evidence: dict[str, list[tuple[float, SpeciesCandidate | None]]] = {}
        for weight, prediction in zip(weights, history, strict=True):
            candidates = {candidate.species_id: candidate for candidate in prediction.candidates}
            for species_id in set(evidence) | set(candidates):
                evidence.setdefault(species_id, []).append((weight, candidates.get(species_id)))
        total_weight = sum(weights)
        ranked_values: list[tuple[float, SpeciesCandidate, float, float | None]] = []
        for values in evidence.values():
            candidate = next(candidate for _, candidate in reversed(values) if candidate is not None)
            score = sum(weight * (item.score if item is not None else 0.0) for weight, item in values)
            score /= total_weight
            present_sim_weight = sum(
                weight for weight, item in values if item is not None and item.similarity is not None
            )
            similarity = (
                sum(
                    weight * item.similarity
                    for weight, item in values
                    if item is not None and item.similarity is not None
                )
                / present_sim_weight
                if present_sim_weight > 0.0
                else None
            )
            ranking_value = (
                sum(
                    weight
                    * (
                        item.similarity
                        if item is not None and item.similarity is not None
                        else item.score
                        if item is not None
                        else 0.0
                    )
                    for weight, item in values
                )
                / total_weight
            )
            ranked_values.append((ranking_value, candidate, score, similarity))
        all_ranked = sorted(
            ranked_values,
            key=lambda item: (-item[0], item[1].species_id),
        )
        ranked = all_ranked[: self.settings.species_top_k]
        votes: dict[str, float] = {candidate.species_id: 0.0 for _, candidate, _, _ in all_ranked}
        top1_counts: dict[str, int] = {}
        for weight, prediction in zip(weights, history, strict=True):
            if prediction.candidates:
                species_id = prediction.candidates[0].species_id
                votes[species_id] = votes.get(species_id, 0.0) + weight
                top1_counts[species_id] = top1_counts.get(species_id, 0) + 1
        candidates = tuple(
            replace(
                candidate,
                score=round(score, 6),
                similarity=round(similarity, 6) if similarity is not None else None,
            )
            for _, candidate, score, similarity in ranked
        )
        top_similarity = ranked[0][3] if ranked else None
        top_species_id = ranked[0][1].species_id if ranked else None
        latest_species_ids = {candidate.species_id for candidate in latest.candidates}
        latest_top_species_id = latest.candidates[0].species_id if latest.candidates else None
        limited_candidates = len(latest.candidates) < 2
        # The classifier's margin is measured against its full catalog. Do not
        # recompute it from a truncated top-k response.
        margin = latest.margin
        latest_accepts_top = latest.accepted and top_species_id in latest_species_ids
        top_votes = votes.get(top_species_id, 0.0) if top_species_id is not None else 0.0
        competing_votes = max(
            (count for species_id, count in votes.items() if species_id != top_species_id),
            default=0.0,
        )
        vote_winner = bool(ranked and top_votes > competing_votes)
        latest_top_matches = top_species_id == latest_top_species_id
        if limited_candidates:
            decision_evidence = (
                latest.margin is not None
                and latest.margin >= self.settings.species_min_margin
                or latest.margin is None
                and vote_winner
            )
        else:
            decision_evidence = (
                vote_winner
                and latest.margin is not None
                and latest.margin >= self.settings.species_min_margin
            )
        aggregate_gates = bool(
            top_similarity is not None
            and top_similarity >= self.settings.species_min_similarity
            and latest_accepts_top
            and latest_top_matches
            and decision_evidence
        )
        # Consistent multi-frame consensus stabilizes borderline low-resolution crops
        # when >=3 observations agree on the exact same top-1 species.
        consistent_top1 = top1_counts.get(top_species_id, 0) if top_species_id is not None else 0
        agg_margin = all_ranked[0][0] - all_ranked[1][0] if len(all_ranked) >= 2 else latest.margin
        relaxed_margin = 0.5 * self.settings.species_min_margin
        consensus_promoted = bool(
            not aggregate_gates
            and len(history) >= 3
            and not latest.accepted
            and latest.reason == "ambiguous_candidates"
            and top_similarity is not None
            and top_similarity >= self.settings.species_min_similarity
            and latest_top_matches
            and consistent_top1 >= 3
            and top_votes >= 2.0 * competing_votes
            and latest.margin is not None
            and latest.margin >= relaxed_margin
            and (agg_margin is None or agg_margin >= relaxed_margin)
        )
        accepted = aggregate_gates or consensus_promoted
        if consensus_promoted:
            reason = "accepted_by_consensus"
        elif not latest.accepted:
            reason = latest.reason
        elif top_similarity is None or top_similarity < self.settings.species_min_similarity:
            reason = "below_similarity_threshold"
        elif top_species_id not in latest_species_ids:
            reason = "not_in_latest_prediction"
        elif not latest_top_matches:
            reason = "latest_prediction_disagrees"
        elif not decision_evidence:
            reason = "ambiguous_candidates"
        else:
            reason = "accepted"
        return SpeciesPrediction(
            candidates=candidates,
            accepted=accepted,
            reason=reason,
            top_similarity=round(top_similarity, 6) if top_similarity is not None else None,
            margin=round(margin, 6) if margin is not None else None,
            candidate_count=latest.candidate_count,
            region_code=latest.region_code,
            catalog_version=latest.catalog_version,
            candidate_scope=latest.candidate_scope,
            location_profile_id=latest.location_profile_id,
            location_profile_name=latest.location_profile_name,
            location_distance_km=latest.location_distance_km,
            observation_month=latest.observation_month,
            temporal_window_months=latest.temporal_window_months,
            occurrence_dataset_version=latest.occurrence_dataset_version,
            coordinates_used=latest.coordinates_used,
            fallback_reason=latest.fallback_reason,
        )

    def _stabilize_prediction(self, track: Track, prediction: SpeciesPrediction) -> SpeciesPrediction:
        current = track.species_prediction
        if current is None or not current.accepted:
            track.species_stability = "stable"
            if prediction.accepted and prediction.candidates:
                track.pending_species_id = None
                track.pending_species_hits = 0
            return prediction

        current_species_id = current.candidates[0].species_id if current.candidates else None
        next_species_id = prediction.candidates[0].species_id if prediction.candidates else None
        if not prediction.accepted or next_species_id == current_species_id:
            track.pending_species_id = None
            track.pending_species_hits = 0
            if prediction.accepted:
                track.species_stability = "stable"
                return prediction
            track.species_stability = "held"
            return current

        if next_species_id == track.pending_species_id:
            track.pending_species_hits += 1
        else:
            track.pending_species_id = next_species_id
            track.pending_species_hits = 1

        if track.pending_species_hits >= self.settings.species_switch_confirmations:
            track.pending_species_id = None
            track.pending_species_hits = 0
            track.species_stability = "stable"
            return prediction
        track.species_stability = "switch_pending"
        return current

    def _crop(self, image: Image.Image, box: Box) -> Image.Image:
        return crop_bird_square(
            image,
            box,
            padding_ratio=self.settings.crop_padding_ratio,
            max_side_px=self.settings.species_max_crop_side_px,
        )

    def _quality(self, image: Image.Image, box: Box, detection_score: float) -> float:
        width, height = image.size
        left = max(0, int(box.x1))
        top = max(0, int(box.y1))
        right = min(width, max(left + 1, int(box.x2)))
        bottom = min(height, max(top + 1, int(box.y2)))
        with (
            image.crop((left, top, right, bottom)) as tight,
            tight.convert("L") as grayscale,
            grayscale.resize((64, 64)) as resized,
            resized.filter(ImageFilter.FIND_EDGES) as edges,
        ):
            edge_variance = ImageStat.Stat(edges).var[0]
        size_score = min(1.0, box.short_side / 256.0)
        sharpness_score = min(1.0, edge_variance / 1000.0)
        return float(detection_score * size_score * (0.5 + 0.5 * sharpness_score))

    def _track_response(self, track: Track, width: int, height: int) -> TrackResponse:
        box = track.predicted_box or track.box
        normalized = box.normalized(width, height)
        recognizable = self._recognizable(track)
        if self.species.backend == "disabled":
            species = SpeciesResultResponse(
                state="unavailable",
                note="species classification is not configured; detection does not prove species",
            )
        elif track.species_prediction is not None:
            prediction = track.species_prediction
            species = SpeciesResultResponse(
                state="candidate" if prediction.accepted else "unknown",
                stability=track.species_stability if prediction.accepted else None,
                model=track.species_model,
                candidates=[
                    SpeciesCandidateResponse.model_validate(item, from_attributes=True)
                    for item in prediction.candidates
                ],
                decision=SpeciesDecisionResponse(
                    accepted=prediction.accepted,
                    reason=prediction.reason,
                    top_similarity=prediction.top_similarity,
                    margin=prediction.margin,
                    min_similarity=(
                        self.settings.species_min_similarity if self.species.backend == "open-clip" else None
                    ),
                    min_margin=(
                        self.settings.species_min_margin if self.species.backend == "open-clip" else None
                    ),
                    candidate_count=prediction.candidate_count,
                    region_code=prediction.region_code,
                    catalog_version=prediction.catalog_version,
                    candidate_scope=prediction.candidate_scope,
                    location_profile_id=prediction.location_profile_id,
                    location_profile_name=prediction.location_profile_name,
                    location_distance_km=prediction.location_distance_km,
                    observation_month=prediction.observation_month,
                    temporal_window_months=prediction.temporal_window_months,
                    occurrence_dataset_version=prediction.occurrence_dataset_version,
                    coordinates_used=prediction.coordinates_used,
                    fallback_reason=prediction.fallback_reason,
                ),
                note=(
                    "candidate passed configured open-set gates; user confirmation is still required"
                    if prediction.accepted
                    else "no species passed the open-set gates; alternatives are provided for review only"
                ),
            )
        else:
            species = SpeciesResultResponse(
                state="waiting_for_quality",
                model=self.species.name,
                note="waiting for a stable track and a sufficiently large, clear crop",
            )
        return TrackResponse(
            track_id=track.track_id,
            appearance_revision=track.appearance_revision,
            state="confirmed" if track.hits >= self.settings.track_confirm_hits else "tentative",
            visibility="temporarily_lost" if track.missed_frames else "detected",
            bbox=NormalizedBox(x1=normalized[0], y1=normalized[1], x2=normalized[2], y2=normalized[3]),
            detection_score=round(track.detection_score, 6),
            short_side_px=round(track.box.short_side, 2),
            recognizable=recognizable,
            hits=track.hits,
            species=species,
        )
