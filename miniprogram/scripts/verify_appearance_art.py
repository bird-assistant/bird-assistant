"""Validate unchanged existing pixels and the exact generated sprites consumed by the client."""

import base64
import hashlib
import json
import struct
import zlib
from pathlib import Path

from PIL import Image


def audited_path(root, name):
    """Keep the original proof keys for the ornament archived in 0.4.113."""
    if name == "miniprogram/assets/sharing-cloud.png":
        assert not (root / name).exists(), "retired artwork is back in the app"
        return root / "docs/design/retired-04113/assets/sharing-cloud.png"
    return root / name


def repacked_pngs(root):
    """Keep the historical pixel audit immutable and verify the later IDAT-only packing."""
    proofs = [
        json.loads((root / name).read_text())
        for name in [
            "docs/design/review-0.4.104/evidence/png-idat-proof.json",
            "docs/design/review-0.4.109/png-idat-proof.json",
        ]
    ]
    rows = {}
    for proof in proofs:
        names = set()
        for current in proof["rows"]:
            name = "miniprogram/assets/" + current["path"]
            assert name not in names
            names.add(name)
            previous = rows.get(name)
            if previous:
                assert current["originalSHA256"] == previous["repackedSHA256"], name
                assert current["before"] == previous["after"], name
                for key in [
                    "decodedRGBA", "size", "uncompressedIDATSHA256",
                    "nonIDATChunksSHA256",
                ]:
                    assert current[key] == previous[key], (name, key)
                current = {
                    **current,
                    "originalSHA256": previous["originalSHA256"],
                    "before": previous["before"],
                }
            rows[name] = current
        assert len(names) == proof["files"]
    for name, row in rows.items():
        path = audited_path(root, name)
        raw = path.read_bytes()
        assert hashlib.sha256(raw).hexdigest() == row["repackedSHA256"], path
        image = Image.open(path)
        assert list(image.size) == row["size"], path
        assert (
            hashlib.sha256(image.convert("RGBA").tobytes()).hexdigest()
            == row["decodedRGBA"]
        ), (path, "decoded RGBA changed")
        assert len(raw) == row["after"] < row["before"], path
        assert raw[:8] == b"\x89PNG\r\n\x1a\n", path
        position, compressed, other = 8, b"", b""
        while position < len(raw):
            length = struct.unpack(">I", raw[position : position + 4])[0]
            end = position + length + 12
            assert end <= len(raw), path
            if raw[position + 4 : position + 8] == b"IDAT":
                compressed += raw[position + 8 : position + 8 + length]
            else:
                other += raw[position:end]
            position = end
        assert (
            hashlib.sha256(zlib.decompress(compressed)).hexdigest()
            == row["uncompressedIDATSHA256"]
        ), (path, "PNG scanlines or filters changed")
        assert hashlib.sha256(other).hexdigest() == row["nonIDATChunksSHA256"], (
            path,
            "non-IDAT metadata changed",
        )
    return rows


def main():
    root = Path(__file__).resolve().parents[1]
    audit = json.loads(
        (root / "docs/design/appearance-0.4.87/lossless-png.json").read_text()
    )
    repacked = repacked_pngs(root)
    saved = 0
    legacy_paths = set()
    for row in audit["files"]:
        path = audited_path(root, row["path"])
        raw = path.read_bytes()
        legacy_paths.add(row["path"])
        followup = repacked.get(row["path"])
        if followup:
            assert followup["originalSHA256"] == row["shaAfter"], path
            assert followup["before"] == row["after"], path
        expected_hash = followup["repackedSHA256"] if followup else row["shaAfter"]
        expected_bytes = followup["after"] if followup else row["after"]
        assert hashlib.sha256(raw).hexdigest() == expected_hash, path
        image = Image.open(path)
        assert list(image.size) == row["size"], path
        assert (
            hashlib.sha256(image.convert("RGBA").tobytes()).hexdigest()
            == row["decodedRGBA"]
        ), path
        assert len(raw) == expected_bytes < row["before"], path
        saved += row["before"] - expected_bytes
    saved += sum(
        row["before"] - row["after"]
        for name, row in repacked.items()
        if name not in legacy_paths
    )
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
                "version": "0.4.109",
                "legacyAuditVersion": "0.4.87",
                "repackedPNGs": len(repacked),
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
