"""Generate labelled moving-input diagnostics from the existing licensed photos."""
import argparse
import json
import subprocess
from pathlib import Path

from PIL import Image

p = argparse.ArgumentParser()
p.add_argument("--out", type=Path, required=True)
a = p.parse_args()
a.out.mkdir(parents=True, exist_ok=True)
fixtures = Path(__file__).resolve().parents[1] / "tests/fixtures/core-0498"
cases = []
for bird in ["magpie", "great-tit", "mallard"]:
    image = Image.open(fixtures / (bird + ".jpg")).convert("RGB")
    image.thumbnail((720, 540))
    for index in range(8):
        # Translate the entire real photograph; this is controlled camera pan,
        # not natural bird movement or an original camera recording.
        frame = image.transform(image.size, Image.Transform.AFFINE, (1, 0, index * 2, 0, 1, 0))
        name = bird + "-" + str(index).zfill(2)
        frame.save(a.out / (name + ".png"))
        cases.append({"id": name, "image": name + ".png", "source": bird,
                      "sequence": bird, "frameIndex": index, "expectedBirds": 1,
                      "transformation": "controlled whole-photo pan, 2px per step"})
    image.close()
for index in range(2):
    name = "blank-" + str(index)
    Image.new("RGB", (640, 426), "#b0bab0").save(a.out / (name + ".png"))
    cases.append({"id": name, "image": name + ".png", "source": "blank control",
                  "sequence": "blank", "frameIndex": index, "expectedBirds": 0,
                  "transformation": "explicit negative control"})
(a.out / "manifest.json").write_text(json.dumps({"version": "0.4.99", "cases": cases}, indent=2) + "\n")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "2", "-i",
                str(a.out / "magpie-%02d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p",
                "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", str(a.out / "controlled-pan.mp4")], check=True)
print(json.dumps({"cases": len(cases), "video": "controlled-pan.mp4", "naturalVideo": False}))
