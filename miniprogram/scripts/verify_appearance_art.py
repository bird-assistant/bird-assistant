"""Validate unchanged existing pixels and the exact generated sprites consumed by the client."""

import base64
import hashlib
import json
from pathlib import Path

from PIL import Image


def main():
    root = Path(__file__).resolve().parents[1]
    audit = json.loads(
        (root / "docs/design/appearance-0.4.87/lossless-png.json").read_text()
    )
    saved = 0
    for row in audit["files"]:
        path = root / row["path"]
        raw = path.read_bytes()
        assert hashlib.sha256(raw).hexdigest() == row["shaAfter"], path
        image = Image.open(path)
        assert list(image.size) == row["size"], path
        assert (
            hashlib.sha256(image.convert("RGBA").tobytes()).hexdigest()
            == row["decodedRGBA"]
        ), path
        assert len(raw) == row["after"] < row["before"], path
        saved += row["before"] - row["after"]
    metadata = json.loads(
        (root / "docs/design/appearance-0.4.87/artwork.json").read_text()
    )
    source = (root / "miniprogram/personal/assets/companion-data.ts").read_text()
    packed = json.loads(
        source.removeprefix("export const companionData=").strip().removesuffix(";")
    )
    for name, row in metadata["artwork"].items():
        raw = (root / row["runtimePath"]).read_bytes()
        assert hashlib.sha256(raw).hexdigest() == row["sha256"]
        assert base64.b64decode(packed[name]["data"], validate=True) == raw
        assert packed[name]["hash"] == row["sha256"][:16]
        assert packed[name]["bytes"] == len(raw)
        image = Image.open(root / row["runtimePath"])
        assert image.mode == "RGBA" and image.size == (176, 176)
        alpha = image.getchannel("A")
        assert alpha.getextrema() == (0, 255)
        assert all(
            alpha.getpixel(p) == 0 for p in [(0, 0), (0, 175), (175, 0), (175, 175)]
        )
        coverage = sum(v > 0 for v in alpha.tobytes()) / (176 * 176)
        assert 0.05 < coverage < 0.9
    print(
        json.dumps(
            {
                "version": "0.4.87",
                "existingPNGs": len(audit["files"]),
                "decodedPixelsUnchanged": True,
                "bytesSaved": saved,
                "newTransparentSprites": len(packed),
                "runtimeBytesMatch": True,
            }
        )
    )


if __name__ == "__main__":
    main()
