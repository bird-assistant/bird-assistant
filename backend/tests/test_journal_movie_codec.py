"""Real CPU codecs verify page order, layer order and exact trimmed music loops."""

import copy
import math
import shutil
import struct
import subprocess
import wave

import pytest
from PIL import Image, ImageDraw

from bird_business.config import BusinessSettings
from bird_business.journal_movie_codec import MovieCancelled, MovieInvalid, render_movie, timeline

CODECS = bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))


def document():
    music = {
        "version": 1,
        "format": "wav",
        "duration": 1,
        "start": 0.25,
        "end": 0.75,
        "loop": False,
        "muted": False,
        "title": "Exact interval",
    }
    video = {
        "version": 1,
        "format": "mp4",
        "duration": 1,
        "start": 0.6,
        "end": 0.9,
        "loop": True,
        "muted": True,
        "title": "Green only",
    }
    return {
        "version": 2,
        "width": 64,
        "height": 64,
        "ratio": "1:1",
        "pages": [
            {
                "id": "one",
                "backgroundImage": {"src": "base-one"},
                "elements": [
                    {"id": "music", "type": "audio", "src": "music", "media": music},
                    {
                        "id": "video",
                        "type": "video",
                        "src": "video",
                        "x": 16,
                        "y": 20,
                        "w": 32,
                        "h": 24,
                        "rotation": 90,
                        "opacity": 1,
                        "media": video,
                    },
                    {
                        "id": "overlay",
                        "type": "photo",
                        "src": "overlay",
                        "x": 0,
                        "y": 0,
                        "w": 64,
                        "h": 64,
                        "rotation": 0,
                    },
                ],
            },
            {"id": "two", "backgroundImage": {"src": "base-two"}, "elements": []},
        ],
        "playback": {
            "version": 1,
            "mode": "layered",
            "soundtrack": {"pageId": "one", "elementId": "music", "volume": 0.5, "loop": True},
        },
    }


def test_timeline_quantization_and_explicit_limits():
    source = document()
    original = copy.deepcopy(source)
    assert timeline(source)["duration"] == 10
    source["pages"][0]["elements"][1]["media"]["end"] = 6.001
    source["pages"][0]["elements"][1]["media"]["duration"] = 10
    assert timeline(source)["scenes"][0]["duration"] == 130 / 24
    assert original["pages"][0]["elements"][1]["media"]["end"] == 0.9
    source["pages"][0]["elements"].insert(1, copy.deepcopy(source["pages"][0]["elements"][1]))
    with pytest.raises(MovieInvalid, match="playback limit"):
        timeline(source)


@pytest.mark.parametrize(
    "mutation",
    [
        lambda d: d.update(ratio="unsupported"),
        lambda d: d["pages"][0].update(backgroundImage=None),
        lambda d: d["pages"][0]["elements"][-1].update(x=1),
        lambda d: d["pages"][0]["elements"][1].update(x=63),
        lambda d: d["pages"][0]["elements"][1]["media"].update(start=0.9, end=0.6),
        lambda d: d["playback"]["soundtrack"].update(elementId="missing"),
    ],
)
def test_invalid_compositions_fail_before_spawning_a_codec(mutation):
    source = document()
    mutation(source)
    with pytest.raises((MovieInvalid, TypeError)):
        timeline(source)


@pytest.mark.skipif(not CODECS, reason="real FFmpeg/FFprobe CPU codecs are not installed")
def test_real_movie_preserves_page_layers_rotation_and_trimmed_loop_across_pages(tmp_path):
    first, second, over = tmp_path / "one.png", tmp_path / "two.png", tmp_path / "over.png"
    Image.new("RGB", (64, 64), "red").save(first)
    Image.new("RGB", (64, 64), (220, 120, 15)).save(second)
    layer = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    ImageDraw.Draw(layer).rectangle((28, 28, 35, 35), fill="blue")
    layer.save(over)
    audio = tmp_path / "music.wav"
    with wave.open(str(audio), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(48000)
        data = []
        for i in range(48000):
            frequency = 220 if i < 12000 else 440 if i < 36000 else 880
            data.append(struct.pack("<h", int(5000 * math.sin(i * 2 * math.pi * frequency / 48000))))
        file.writeframes(b"".join(data))
    video = tmp_path / "clip.mp4"
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "color=red:s=32x24:d=0.5",
            "-f",
            "lavfi",
            "-i",
            "color=green:s=32x24:d=0.5",
            "-filter_complex",
            "[0:v][1:v]concat=n=2:v=1:a=0",
            "-an",
            "-c:v",
            "libx264",
            "-threads",
            "1",
            str(video),
        ],
        check=True,
        timeout=20,
        capture_output=True,
    )
    source = document()
    snapshot = copy.deepcopy(source)
    originals = {path: path.read_bytes() for path in (first, second, over, audio, video)}
    updates = []
    movie, plan = render_movie(
        BusinessSettings(),
        source,
        {
            "base-one": first,
            "base-two": second,
            "overlay": over,
            "music": audio,
            "video": video,
        },
        tmp_path,
        lambda: None,
        updates.append,
    )
    assert source == snapshot
    assert all(path.read_bytes() == raw for path, raw in originals.items())
    assert plan["duration"] == 10 and movie.stat().st_size > 1000
    for seconds, expected in [(1.0, (255, 0, 0)), (6.0, (220, 120, 15))]:
        raw = subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-ss",
                str(seconds),
                "-i",
                str(movie),
                "-frames:v",
                "1",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
                "-",
            ],
            check=True,
            timeout=20,
            capture_output=True,
        ).stdout

        def pixel(x, y, frame=raw):
            return tuple(frame[(y * 64 + x) * 3 : (y * 64 + x) * 3 + 3])

        assert all(abs(a - b) < 12 for a, b in zip(pixel(2, 2), expected, strict=True))
        if seconds < 5:
            assert pixel(32, 32)[2] > 190  # Blue overlay stays above video.
            assert pixel(32, 19)[1] > 80 and pixel(32, 19)[0] < 30  # Rotated trimmed green picture.
    for seconds in [2.0, 8.0]:
        raw = subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-ss",
                str(seconds),
                "-i",
                str(movie),
                "-t",
                "0.2",
                "-vn",
                "-ac",
                "1",
                "-ar",
                "48000",
                "-f",
                "s16le",
                "-",
            ],
            check=True,
            timeout=20,
            capture_output=True,
        ).stdout
        samples = struct.unpack("<" + "h" * (len(raw) // 2), raw)
        crossings = sum(a < 0 <= b for a, b in zip(samples, samples[1:], strict=False))
        assert abs(crossings / (len(samples) / 48000) - 440) < 12
        rms = math.sqrt(sum(v * v for v in samples) / len(samples))
        assert 1100 < rms < 1400  # Gain 0.5 retained on both pages.


@pytest.mark.skipif(not CODECS, reason="real FFmpeg/FFprobe CPU codecs are not installed")
def test_real_codec_cancellation_leaves_sources_untouched(tmp_path):
    path = tmp_path / "page.png"
    Image.new("RGB", (64, 64), "red").save(path)
    source = document()
    source["pages"] = [{"id": "one", "elements": [], "backgroundImage": {"src": "frame"}}]
    del source["playback"]
    original = path.read_bytes()
    ticks = []

    def cancel():
        ticks.append(True)
        raise MovieCancelled()

    with pytest.raises(MovieCancelled):
        render_movie(BusinessSettings(), source, {"frame": path}, tmp_path, cancel, lambda _: None)
    assert ticks and path.read_bytes() == original


@pytest.mark.skipif(not CODECS, reason="ffmpeg required")
@pytest.mark.parametrize("actual", [3, 2.8])
def test_phone_landscape_recording_and_short_video(tmp_path, actual):
    """A recording can outlast a short video on a five-second page."""
    frame = tmp_path / "frame.png"
    Image.new("RGB", (720, 540), "white").save(frame)
    source = document()
    source.update(width=900, height=675, ratio="4:3", playback={"version": 1, "mode": "layered"})
    page = source["pages"][0]
    source["pages"] = [page]
    audio, video, _ = page["elements"]
    page["elements"] = [video, audio]
    video.update(x=75, y=90, w=521, h=293, rotation=0, opacity=0.83)
    video["media"].update(duration=3, start=0, end=3, loop=False, muted=False)
    audio["media"].update(duration=4.44, start=0, end=4.44, format="mp3")
    sound = tmp_path / "record.mp3"
    film = tmp_path / "clip.mp4"
    for inputs, path in [
        (["-f", "lavfi", "-i", "sine=frequency=430:duration=4.44:sample_rate=16000"], sound),
        (
            [
                "-f",
                "lavfi",
                "-i",
                f"color=green:s=640x360:d={actual}",
                "-f",
                "lavfi",
                "-i",
                f"sine=frequency=550:duration={actual}",
                "-c:v",
                "libx264",
                "-c:a",
                "aac",
            ],
            film,
        ),
    ]:
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", *inputs, "-threads", "1", str(path)],
            capture_output=True,
            check=True,
            timeout=20,
        )
    movie, plan = render_movie(
        BusinessSettings(),
        source,
        {"base-one": frame, "music": sound, "video": film},
        tmp_path,
        lambda: None,
        lambda _: None,
    )
    assert plan["duration"] == 5
    assert movie.stat().st_size > 1000
