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
