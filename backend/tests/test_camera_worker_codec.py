"""Decode the shipped client JPEG through independent Pillow, not its marker parser."""

import base64
import io
import json
import shutil
import subprocess
from pathlib import Path

import pytest
from PIL import Image


@pytest.mark.parametrize(
    ("width", "height", "color"),
    [(16, 16, (255, 0, 0)), (19, 13, (0, 255, 0)), (17, 31, (0, 0, 255)), (640, 480, (120, 80, 200))],
)
def test_client_worker_jpeg_decodes_with_correct_dimensions_and_channels(width, height, color):
    node = shutil.which("node")
    if not node:
        pytest.skip("Independent client codec check requires Node")
    worker = Path(__file__).parents[2] / "miniprogram/miniprogram/workers/jpeg-encoder.js"
    script = """
const codec=require(process.argv[1]),[w,h,r,g,b]=JSON.parse(process.argv[2]);
const p=new Uint8Array(w*h*4);
for(let i=0;i<p.length;i+=4){p[i]=r;p[i+1]=g;p[i+2]=b;p[i+3]=255;}
process.stdout.write(Buffer.from(codec.encodeRgbaToJpeg(p,w,h,.90)).toString('base64'));
"""
    result = subprocess.run(
        [node, "-e", script, str(worker), json.dumps([width, height, *color])],
        check=True,
        capture_output=True,
        text=True,
        timeout=20,
    )
    with Image.open(io.BytesIO(base64.b64decode(result.stdout))) as image:
        image.load()
        assert image.format == "JPEG"
        assert image.size == (width, height)
        rgb = image.convert("RGB")
        try:
            actual = rgb.getpixel((width // 2, height // 2))
            assert all(abs(left - right) <= 3 for left, right in zip(actual, color, strict=True))
        finally:
            rgb.close()
