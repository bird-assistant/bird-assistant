from bird_business.photo_gateway import merge_subjects


def test_unmatched_provider_detections_do_not_duplicate_each_other():
    candidate = {"species_id": "bird", "score": 0.9}
    box = {"x1": 0.1, "y1": 0.2, "x2": 0.3, "y2": 0.4}
    external = [
        {"rank": 1, "bbox": box, "candidates": [candidate]},
        {"rank": 2, "bbox": dict(box), "candidates": [candidate]},
        {"rank": 3, "bbox": {"x1": 0.6, "y1": 0.2, "x2": 0.8, "y2": 0.4}, "candidates": [candidate]},
    ]
    local = [{"rank": 1, "bbox": {"x1": 0.01, "y1": 0.01, "x2": 0.05, "y2": 0.05}, "candidates": [candidate]}]
    merged = merge_subjects(local, external)
    assert len(merged) == 3
    assert [item["rank"] for item in merged] == [1, 2, 3]


def test_same_species_nested_and_separate_birds_and_better_evidence():
    box = {"x1": 0.05, "y1": 0.05, "x2": 0.5, "y2": 0.6}
    bird = {"rank": 1, "state": "candidate", "bbox": box, "candidates": [{"species_id": "tit"}]}
    head = {**bird, "rank": 2, "bbox": {"x1": 0.1, "y1": 0.1, "x2": 0.2, "y2": 0.2}}
    other = {**bird, "rank": 3, "bbox": {"x1": 0.52, "y1": 0.1, "x2": 0.8, "y2": 0.6}}
    assert merge_subjects([], [bird, head, other]) == [bird, other]
    different = {**head, "candidates": [{"species_id": "finch"}]}
    assert merge_subjects([], [bird, different]) == [bird, different]
    weak = {**bird, "state": "unknown", "candidates": []}
    assert merge_subjects([], [weak, {**bird, "rank": 2}]) == [bird]
