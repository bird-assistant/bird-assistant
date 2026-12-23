"""Verify lossless originals, archived palette variants, new journal assets and bundled companion art."""

import base64
import hashlib
import json
import struct
import zlib
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

# PR 70 (10dcf52). These indexed PNGs trade some color precision for package size.
# Preserve both sides of the change. Historical IDAT and pixel proofs still apply
# to the exact originals, and these pins independently cover each shipped file.
PALETTE_SHA256 = {
    "blossom.png": "2d1f4668868f0df51dcffa7260b2e072e67cc80e1fb9eba2273c64e5391ab42e",
    "branch.png": "8b323677cec637abef2d01c200cfb9fc36d9fa3c88387db199497d2b5188e0ff",
    "butterfly.png": "a03e2f5d6e262ee7bc795e7cb95bee2575bf5b308d8049254186bc9304d349d3",
    "cloudlet.png": "89b03ba194fbbc39e8a9bb34054e843d6de23e8610ec6acd9e64d4c33f27d201",
    "compass.png": "05fac54b518cebe32dcc2eca2bec51773ad1458b7472ae9fa4716cd103d52199",
    "flower.png": "baa6ef699722f0fda5fe07ebdb82fa8b0defac28c74a414712e68a74a49715b2",
    "ginkgo.png": "4752909073dd03546c6553d5883bf43222b74b745da18edc2ac5e7ddcbc6ccae",
    "moon.png": "c74ae4e0675c9dca85ca1fcbe1cd12d3237a107c91b1d3a0660795fdd095d1fd",
    "postmark.png": "eb86a1baa6df1287fd5f513a80606af4deae4b54e2e660eb9128e925b37bfb31",
    "stamp.png": "587ac97b51bc46221842a60ec04cebddde422c44b8dc0b3770fc16183e9c3ac0",
    "star.png": "0dda702bb52226a4a3ca4c23b721635b75db73360f211a3abb3e309afce92a06",
    "sun.png": "e06adbed92537d90b8d7c955457de8624b72941438e5fe77c70fe2e9957e0cb8",
}
DECORATIONS = "miniprogram/assets/decorations/"
ARCHIVE = "docs/design/review-0.4.114/original-decorations"


REVIEW = "docs/design/review-0.4.120"
PREVIOUS = REVIEW + "/previous-decorations"
BEFORE = Path("docs/design/review-0.4.124/before")
CURRENT = "miniprogram/journal/assets/decorations"


def verify_archived_artwork(root):
    """Verify the 0.4.120 artwork as shipped in 0.4.123, including the draft icon."""
    art = json.loads((root / REVIEW / "artwork.json").read_text())
    names = {DECORATIONS + path.name for path in (root / BEFORE / "decorations").glob("*.png")}
    archived = {DECORATIONS + path.name for path in (root / PREVIOUS).glob("*.png")}
    assert names == archived | {DECORATIONS + "tape.png"} and len(names) == 21
    assert set(art) == names | {"miniprogram/assets/icons/draft-inbox.png"}
    for name, record in art.items():
        path = root / BEFORE / name.removeprefix("miniprogram/assets/")
        assert hashlib.sha256(path.read_bytes()).hexdigest() == record["sha256"], path
        with Image.open(path) as source:
            assert source.format == "PNG" and list(source.size) == record["size"], path
            pixels = source.convert("RGBA")
        assert hashlib.sha256(pixels.tobytes()).hexdigest() == record["rgba"], path
        alpha = pixels.getchannel("A")
        low, high = alpha.getextrema()
        assert low == 0 and high >= 230, path
        coverage = sum(a > 10 for a in alpha.tobytes()) / len(alpha.tobytes())
        assert 0.06 < coverage < 0.9, (path, coverage)
    return len(art)


def verify_palette(root, legacy_paths):
    saved = 0
    worst_rms = 0.0
    archive = root / ARCHIVE
    assert {p.name for p in archive.glob("*.png")} == set(PALETTE_SHA256)
    for filename, digest in PALETTE_SHA256.items():
        name = DECORATIONS + filename
        assert name in legacy_paths, name
        runtime = root / PREVIOUS / filename
        raw = runtime.read_bytes()
        assert hashlib.sha256(raw).hexdigest() == digest, runtime
        original = archive / filename
        reduction = original.stat().st_size - len(raw)
        assert reduction > 0, runtime
        saved += reduction
        with Image.open(original) as old, Image.open(runtime) as indexed:
            assert indexed.format == "PNG" and indexed.mode == "P", runtime
            assert old.size == indexed.size == (240, 240), runtime
            before, after = old.convert("RGBA"), indexed.convert("RGBA")
        alpha = before.getchannel("A")
        assert alpha.getbbox() == after.getchannel("A").getbbox(), runtime
        low, high = after.getchannel("A").getextrema()
        assert low == 0 and high >= alpha.getextrema()[1] - 2, runtime
        # Measure visible differences on both ends of the background range.
        for color in ("black", "white"):
            paper = Image.new("RGBA", before.size, color)
            delta = ImageChops.difference(
                Image.alpha_composite(paper, before),
                Image.alpha_composite(paper, after),
            )
            rms = max(ImageStat.Stat(delta).rms[:3])
            assert rms < 2.0, (runtime, color, rms)
            worst_rms = max(worst_rms, rms)
    return saved, round(worst_rms, 4)


# The PNG filter bytes changed after 0.4.138. Preserve the exact input of the
# historical IDAT proofs and also verify the current packaged file independently.
CLOUD = "miniprogram/assets/cloud-scroll-left.png"
CLOUD_BEFORE = "docs/design/review-0.4.146/before/cloud-scroll-left.png"


def verify_cloud(root, proof):
    """Check the archived 0.4.138 bytes, current encoding and every decoded pixel."""
    original, shipped = root / CLOUD_BEFORE, root / CLOUD
    old, new = original.read_bytes(), shipped.read_bytes()
    assert hashlib.sha256(old).hexdigest() == proof["repackedSHA256"], original
    expected = "be7f6d0ab63b675468c1413b0d1287557c6a275f22bb9dd96fd811b30c2309be"
    assert hashlib.sha256(new).hexdigest() == expected, shipped
    assert len(new) < len(old), shipped
    # Refiltering affects inflated IDAT. All other chunks must be byte-identical.
    assert png_payload(old, original)[1] == png_payload(new, shipped)[1], shipped
    with Image.open(original) as before, Image.open(shipped) as after:
        assert before.format == after.format == "PNG" and before.size == after.size, shipped
        assert before.convert("RGBA").tobytes() == after.convert("RGBA").tobytes(), shipped
    return len(old) - len(new)


CLASSIC = {f"miniprogram/assets/avatars/{key}.png" for key in ("finch", "leaf", "mountain", "owl", "water")}


def classic_archive(root, name):
    return root / "docs/design/review-0.4.147/before/avatars" / Path(name).name


def audited_path(root, name, repacked_04124):
    """Resolve archived originals without rewriting historical proofs."""
    if name == CLOUD:
        return root / CLOUD_BEFORE
    if name.startswith("miniprogram/assets/papers/"):
        # The nine papers moved to the journal subpackage. Check the original
        # proofs against the shipped bytes and reject a second main copy.
        filename = name.removeprefix("miniprogram/assets/papers/")
        assert filename == Path(filename).name and filename.endswith(".png"), name
        assert not (root / name).exists(), name
        return root / "miniprogram/journal/assets/textures" / filename
    if name == "miniprogram/assets/sharing-cloud.png":
        assert not (root / name).exists(), "retired artwork is back in the app"
        return root / "docs/design/retired-04113/assets/sharing-cloud.png"
    if name.startswith(DECORATIONS) and name[len(DECORATIONS) :] in PALETTE_SHA256:
        return root / ARCHIVE / name[len(DECORATIONS) :]
    if name.startswith(DECORATIONS):
        return root / PREVIOUS / name[len(DECORATIONS) :]
    if name in repacked_04124:
        return root / BEFORE / name.removeprefix("miniprogram/assets/")
    return classic_archive(root, name) if name in CLASSIC else root / name


def png_payload(raw, path):
    """Return inflated scanlines and the exact bytes of every other PNG chunk."""
    assert raw[:8] == b"\x89PNG\r\n\x1a\n", path
    position, compressed, other = 8, bytearray(), bytearray()
    while position < len(raw):
        length = struct.unpack(">I", raw[position : position + 4])[0]
        end = position + length + 12
        assert end <= len(raw), path
        chunk = raw[position + 4 : end - 4]
        assert zlib.crc32(chunk) == int.from_bytes(raw[end - 4 : end], "big"), path
        if chunk[:4] == b"IDAT":
            compressed.extend(chunk[4:])
        else:
            other.extend(raw[position:end])
        position = end
    return zlib.decompress(compressed), bytes(other)


def git_blob(raw):
    """Match the Git object names recorded in the packaging manifest."""
    return hashlib.sha1(f"blob {len(raw)}\0".encode() + raw, usedforsecurity=False).hexdigest()


def verify_recompression(root):
    proof = json.loads((root / "design/png-packaging-04124.json").read_text())
    before = root / BEFORE
    archived = {
        "miniprogram/assets/" + p.relative_to(before).as_posix()
        for group in ("avatars", "icons")
        for p in (before / group).glob("*.png")
    }
    rows = proof["files"]
    assert len(rows) == len(archived) == 35
    assert {row["path"] for row in rows} == archived
    saved = 0
    for row in rows:
        name = row["path"]
        original = before / name.removeprefix("miniprogram/assets/")
        current = classic_archive(root, name) if name in CLASSIC else root / name
        old, new = original.read_bytes(), current.read_bytes()
        assert (len(old), git_blob(old)) == (row["beforeBytes"], row["beforeBlob"]), original
        assert (len(new), git_blob(new)) == (row["afterBytes"], row["afterBlob"]), current
        assert len(new) < len(old) and row["ancillaryChunksEqual"] and row["decodedScanlinesEqual"], name
        assert png_payload(old, original) == png_payload(new, current), name
        for path in (original, current):
            with Image.open(path) as image:
                rgba = image.convert("RGBA").tobytes()
                assert hashlib.sha256(rgba).hexdigest() == row["pixelSHA256"], path
        saved += len(old) - len(new)
    assert saved == proof["bytesSaved"]
    return archived, saved


def verify_journal_artwork(root):
    """Replacements are evaluated against their own source inventory, never as lossless repacks."""
    inventory = json.loads((root / "design/field-journal-04124/delivery-04136.json").read_text())
    old_ids = {p.stem for p in (root / BEFORE / "decorations").glob("*.png")}
    ids = old_ids | {"tit", "egret", "swallow"}
    assert len(ids) == len(inventory) == 24 and {row["id"] for row in inventory} == ids
    assert {p.stem for p in (root / CURRENT).glob("*.png")} == ids
    # Forum repair and travel weather still use the small main-package symbols.
    shared = {p.name for p in (root / DECORATIONS).glob("*.png")}
    assert shared == {"branch.png", "sun.png"}, shared
    # A moving cutout cannot pass. Verify distinct upper and lower poses
    # independently, plus clear edges between adjacent cells.
    walk = json.loads((root / "design/refresh-04138/sprites.json").read_text())
    assert walk["frames"] == 12
    assert [(s["filename"], s["width"], s["height"], s["period"]) for s in walk["sheets"]] == [
        ("swan-black.png", 96, 64, 960), ("swan-ivory.png", 96, 64, 960), ("swan-cygnet.png", 60, 40, 640)
    ]
    for sheet in walk["sheets"]:
        sprite = root / "miniprogram/assets/companion" / sheet["filename"]
        raw = sprite.read_bytes()
        assert (len(raw), hashlib.sha256(raw).hexdigest()) == (sheet["bytes"], sheet["sha256"]), sprite
        size, height = sheet["width"], sheet["height"]
        with Image.open(sprite) as image:
            assert image.format == "PNG" and image.size == (12 * size, height), sprite
            rgba = image.convert("RGBA")
            cells = [rgba.crop((i * size, 0, (i + 1) * size, height)) for i in range(12)]
            for cell in cells:
                left, top, right, bottom = cell.getchannel("A").getbbox()
                assert min(left, top, size - right, height - bottom) >= 1, sprite
            for a, b in [(0, height // 2), (height * 3 // 5, height)]:
                assert len({c.crop((0, a, size, b)).tobytes() for c in cells}) == 12, sprite
    for filename in shared:
        icon = root / DECORATIONS / filename
        assert icon.read_bytes() == (root / BEFORE / "decorations" / filename).read_bytes(), icon
    for row in inventory:
        path = root / CURRENT / (row["id"] + ".png")
        raw = path.read_bytes()
        assert (len(raw), hashlib.sha256(raw).hexdigest()) == (row["bytes"], row["sha256"]), path
        with Image.open(path) as image:
            assert image.format == "PNG" and image.size == (row["width"], row["height"]), path
            left, top, right, bottom = row["crop"]
            assert image.width <= right - left and image.height <= bottom - top, path
            assert max(image.size) >= 360, path
            low, high = image.convert("RGBA").getchannel("A").getextrema()
            assert low <= 1 and high >= 230, path
    return len(ids)


def repacked_pngs(root, repacked_04124):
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
                    "decodedRGBA",
                    "size",
                    "uncompressedIDATSHA256",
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
        path = audited_path(root, name, repacked_04124)
        raw = path.read_bytes()
        assert hashlib.sha256(raw).hexdigest() == row["repackedSHA256"], path
        image = Image.open(path)
        assert list(image.size) == row["size"], path
        assert hashlib.sha256(image.convert("RGBA").tobytes()).hexdigest() == row["decodedRGBA"], (
            path,
            "decoded RGBA changed",
        )
        assert len(raw) == row["after"] < row["before"], path
        scanlines, other = png_payload(raw, path)
        assert hashlib.sha256(scanlines).hexdigest() == row["uncompressedIDATSHA256"], path
        assert hashlib.sha256(other).hexdigest() == row["nonIDATChunksSHA256"], path
    return rows


def main():
    root = Path(__file__).resolve().parents[1]
    audit = json.loads((root / "docs/design/appearance-0.4.87/lossless-png.json").read_text())
    repacked_04124, saved_04124 = verify_recompression(root)
    repacked = repacked_pngs(root, repacked_04124)
    cloud_saved = verify_cloud(root, repacked[CLOUD])
    saved = 0
    legacy_paths = set()
    for row in audit["files"]:
        path = audited_path(root, row["path"], repacked_04124)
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
        assert hashlib.sha256(image.convert("RGBA").tobytes()).hexdigest() == row["decodedRGBA"], path
        assert len(raw) == expected_bytes < row["before"], path
        saved += row["before"] - expected_bytes
    saved += sum(row["before"] - row["after"] for name, row in repacked.items() if name not in legacy_paths)
    reduction, rms = verify_palette(root, legacy_paths)
    archived_artwork_count = verify_archived_artwork(root)
    journal_count = verify_journal_artwork(root)
    metadata = json.loads((root / "docs/design/appearance-0.4.87/artwork.json").read_text())
    source = (root / "miniprogram/personal/assets/companion-data.ts").read_text()
    packed = json.loads(source.removeprefix("export const companionData=").strip().removesuffix(";"))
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
        assert all(alpha.getpixel(p) == 0 for p in [(0, 0), (0, 175), (175, 0), (175, 175)])
        coverage = sum(v > 0 for v in alpha.tobytes()) / (176 * 176)
        assert 0.05 < coverage < 0.9
    print(
        json.dumps(
            {
                "version": "0.4.138",
                "refreshPoses": {"black": 12, "ivory": 12, "cygnet": 12},
                "archivedJournalAndDraftPNGs": archived_artwork_count,
                "verifiedJournalPNGs": journal_count,
                "repacked04124PNGs": len(repacked_04124),
                "repacked04124BytesSaved": saved_04124,
                "cloudRefilterBytesSaved": cloud_saved,
                "legacyAuditVersion": "0.4.87",
                "repackedPNGs": len(repacked),
                "existingPNGs": len(audit["files"]),
                "historicalDecodedPixelsUnchanged": True,
                "archivedPaletteVariants": len(PALETTE_SHA256),
                "paletteBytesSaved": reduction,
                "maxCompositeChannelRMS": rms,
                "bytesSaved": saved,
                "archivedTransparentSprites": len(packed),
                "refreshStrips": len(
                    json.loads((root / "design/refresh-04138/sprites.json").read_text())["sheets"]
                ),
                "runtimeBytesMatch": True,
            }
        )
    )


if __name__ == "__main__":
    main()
