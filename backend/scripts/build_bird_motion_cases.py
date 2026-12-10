"""Prepare labelled natural-motion samples and explicitly synthetic stress controls."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance


def boxes(mask: Image.Image) -> list[dict]:
    pixels = np.asarray(mask)
    height, width = pixels.shape
    result = []
    for identity in np.unique(pixels):
        if identity in (0, 255):
            continue
        ys, xs = np.where(pixels == identity)
        result.append(
            {
                "id": int(identity),
                "box": {
                    "x1": int(xs.min()) / width,
                    "y1": int(ys.min()) / height,
                    "x2": (int(xs.max()) + 1) / width,
                    "y2": (int(ys.max()) + 1) / height,
                },
            }
        )
    return result


def build(source: Path, output: Path) -> None:
    output.mkdir(parents=True, exist_ok=True)
    cases = []
    for sequence in ("blackswan", "flamingo", "mallard-water", "mallard-fly"):
        images = sorted((source / "JPEGImages" / sequence).glob("*.jpg"))
        if not images:
            raise ValueError("Missing downloaded sequence: " + sequence)
        for stride in (5, 12):
            for index, image_path in enumerate(images[::stride]):
                variants = (
                    ("natural", "dimmed", "distant", "missing")
                    if (sequence == "blackswan" and stride == 5)
                    else ("natural",)
                )
                for variant in variants:
                    with (
                        Image.open(image_path) as original,
                        Image.open(
                            source / "Annotations" / sequence / (image_path.stem + ".png")
                        ) as original_mask,
                    ):
                        image = original.convert("RGB")
                        mask = original_mask.copy()
                        if variant == "dimmed":
                            image = ImageEnhance.Brightness(image).enhance(0.25)
                        elif variant == "distant":
                            w, h = image.size
                            image_small = image.resize((w // 4, h // 4), Image.Resampling.LANCZOS)
                            mask_small = mask.resize(image_small.size, Image.Resampling.NEAREST)
                            image = Image.new("RGB", (w, h), "#9aa8a2")
                            mask = Image.new("L", (w, h))
                            position = ((w - image_small.width) // 2, (h - image_small.height) // 2)
                            image.paste(image_small, position)
                            mask.paste(mask_small.convert("L"), position)
                        elif variant == "missing" and index in (3, 4):
                            image = Image.new("RGB", image.size, "#9aa8a2")
                            mask = Image.new("L", mask.size)
                        reference = boxes(mask)
                        identity = f"{sequence}-s{stride}-{variant}-{image_path.stem}"
                        image.save(output / (identity + ".png"))
                        cases.append(
                            {
                                "id": identity,
                                "image": identity + ".png",
                                "source": sequence,
                                "sequence": f"{sequence}-s{stride}-{variant}",
                                "frameIndex": index,
                                "datasetFrame": int(image_path.stem),
                                "stride": stride,
                                "expected": reference,
                                "expectedBirds": len(reference),
                                "transformation": variant,
                                "naturalMotion": variant == "natural",
                            }
                        )
    (output / "manifest.json").write_text(
        json.dumps(
            {
                "version": "0.4.100",
                "cases": cases,
                "scope": (
                    "DAVIS foreground-object box diagnostics; "
                    "not exhaustive bird labels or official DAVIS scoring"
                ),
                "cadence": (
                    "Original timestamps unknown. Dataset strides 5/12; "
                    "replay clock is explicitly controlled."
                ),
                "synthetic": (
                    "Dimmed brightness 0.25; distant image inset at quarter size; "
                    "missing frames 3/4 replaced."
                ),
                "provenance": str(source / "provenance.json"),
            },
            indent=2,
        )
        + "\n"
    )
    print(json.dumps({"cases": len(cases), "natural": sum(c["naturalMotion"] for c in cases)}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    build(args.source, args.out)
