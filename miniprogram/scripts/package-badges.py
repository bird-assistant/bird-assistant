"""Encode approved raster masters for the field subpackage; never generate artwork."""
import json
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parents[1]
design = root / "docs/design/badges-v1"
manifest = json.loads((design / "artwork.json").read_text())
for item in manifest["artwork"]:
    image = Image.open(design / item["master"]).convert("RGBA")
    if image.size != (1280, 1280):
        raise ValueError(f"Unexpected master canvas: {item['id']}")
    image.thumbnail((320, 320), Image.Resampling.LANCZOS)
    destination = root / "miniprogram" / item["runtime"].lstrip("/")
    image.quantize(colors=256, method=Image.Quantize.FASTOCTREE).save(destination, optimize=True)
    item["runtimeBytes"] = destination.stat().st_size
(design / "artwork.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
assets = root / "miniprogram/field/assets/badges"
(assets / "contributor-art.png").write_bytes((assets / "3.png").read_bytes())
