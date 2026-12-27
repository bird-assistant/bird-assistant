"""Generate disposable recognition QA media from the existing packaged samples. Requires FFmpeg."""
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1] / ".build"
out = root / "recognition-samples"
out.mkdir(exist_ok=True)


def encode(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", *map(str, args)], check=True)


def inspect(name):
    result = subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", out / name])
    return json.loads(result)["streams"][0]


def generate():
    for stem in ("mandarin-water", "common-kingfisher"):
        encode("-loop", "1", "-framerate", "12", "-i", root / "assets" / (stem + ".jpg"), "-t", "2",
               "-vf", "scale=640:360:force_original_aspect_ratio=decrease,pad=640:360:(ow-iw)/2:(oh-ih)/2",
               "-pix_fmt", "yuv420p", "-c:v", "libx264", "-g", "12", out / (stem + ".mp4"))
    encode("-f", "lavfi", "-i", "color=black:size=640x360:rate=12:duration=1", "-c:v", "libx264",
           out / "black.mp4")
    # A single transcode avoids container timebase differences across inputs.
    encode("-i", out / "mandarin-water.mp4", "-i", out / "black.mp4", "-i", out / "common-kingfisher.mp4",
           "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0", "-c:v", "libx264", "-g", "12",
           "-pix_fmt", "yuv420p", out / "switch.mp4")
    encode("-display_rotation:v:0", "90", "-i", out / "switch.mp4", "-c", "copy", out / "portrait.mp4")
    encode("-stream_loop", "12", "-i", out / "switch.mp4", "-c", "copy", out / "long.mp4")
    encode("-f", "lavfi", "-i", "sine=frequency=660:duration=5.1", out / "tone.wav")
    (out / "bad.mp4").write_bytes(b"broken")
    (out / "empty.wav").write_bytes(b"")
    assert float(inspect("switch.mp4")["duration"]) == 5
    assert float(inspect("long.mp4")["duration"]) > 60
    assert any(abs(e.get("rotation", 0)) == 90 for e in inspect("portrait.mp4")["side_data_list"])
    assert float(inspect("tone.wav")["duration"]) == 5.1
    for at in (1, 2.5, 4):
        frame = subprocess.check_output(["ffmpeg", "-loglevel", "error", "-ss", str(at), "-i",
                                         out / "switch.mp4", "-frames:v", "1", "-f", "rawvideo",
                                         "-pix_fmt", "rgb24", "-"])
        assert (max(frame) <= 16) == (at == 2.5)
    print("Verified 1/2.5/4 s bird/black/bird frames, rotation metadata, long clip and tone in", out)


if __name__ == "__main__":
    generate()
