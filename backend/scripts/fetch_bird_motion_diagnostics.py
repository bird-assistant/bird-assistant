"""Fetch selected DAVIS research sequences without downloading the entire archive.

Images: DAVIS site dataset metadata, CC BY-NC 4.0. Attribute the DAVIS 2016/2017
authors; this is a local noncommercial diagnostic, not bundled product content.
https://davischallenge.org/davis2017/code.html
https://github.com/davisvideochallenge/davisvideochallenge.github.io/blob/master/index.html
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import struct
import time
import urllib.error
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ARCHIVE = "https://data.vision.ee.ethz.ch/csergi/share/davis/DAVIS-2017-trainval-480p.zip"
SEQUENCES = ("blackswan", "flamingo", "mallard-water", "mallard-fly")


def byte_range(start: int | None, end: int) -> tuple[bytes, str]:
    value = f"bytes={start}-{end}" if start is not None else f"bytes=-{end}"
    request = urllib.request.Request(ARCHIVE, headers={"Range": value})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                content_range = response.headers.get("Content-Range", "")
                if response.status != 206 or (
                    start is not None and not content_range.startswith(f"bytes {start}-")
                ):
                    raise RuntimeError("The archive server did not honor the bounded Range request")
                return response.read(), content_range
        except (urllib.error.URLError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(attempt + 1)
    raise RuntimeError("Archive fetch failed")


def fetch(output: Path) -> None:
    output.mkdir(parents=True, exist_ok=True)
    tail, archive_range = byte_range(None, 65536)
    end = tail.rfind(b"PK\x05\x06")
    if end < 0:
        raise RuntimeError("ZIP directory not found")
    eocd = tail[end:]
    fields = struct.unpack("<4s4H2LH", eocd[:22])
    size, offset = fields[5:7]
    central, _ = byte_range(offset, offset + size - 1)
    # The directory-only ZipFile shifts local-header offsets by -offset.
    with zipfile.ZipFile(io.BytesIO(central + eocd)) as archive:
        entries = archive.infolist()

    def group(kind: str, sequence: str) -> list[dict]:
        prefix = f"DAVIS/{kind}/480p/{sequence}/"
        selected = [entry for entry in entries if entry.filename.startswith(prefix) and not entry.is_dir()]
        if not selected:
            raise RuntimeError("Missing sequence: " + prefix)
        start = min(entry.header_offset + offset for entry in selected)
        finish = max(entry.header_offset + offset + entry.compress_size + 4096 for entry in selected)
        payload, _ = byte_range(start, finish)
        manifest = []
        for entry in selected:
            position = entry.header_offset + offset - start
            header = struct.unpack("<4s5H3L2H", payload[position : position + 30])
            if header[0] != b"PK\x03\x04":
                raise RuntimeError("Invalid local ZIP header")
            data_start = position + 30 + header[-2] + header[-1]
            compressed = payload[data_start : data_start + entry.compress_size]
            if entry.compress_type == zipfile.ZIP_DEFLATED:
                data = zlib.decompress(compressed, -15)
            elif entry.compress_type == zipfile.ZIP_STORED:
                data = compressed
            else:
                raise RuntimeError("Unsupported compression")
            if len(data) != entry.file_size or zlib.crc32(data) != entry.CRC:
                raise RuntimeError("Archive CRC mismatch: " + entry.filename)
            relative = Path(kind) / sequence / Path(entry.filename).name
            destination = output / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(data)
            manifest.append({"path": str(relative), "sha256": hashlib.sha256(data).hexdigest()})
        print(kind, sequence, len(manifest), flush=True)
        return manifest

    groups = [(kind, sequence) for sequence in SEQUENCES for kind in ("JPEGImages", "Annotations")]
    with ThreadPoolExecutor(max_workers=4) as executor:
        rows = list(executor.map(lambda args: group(*args), groups))
    provenance = {
        "dataset": "DAVIS 2017 trainval 480p",
        "archive": ARCHIVE,
        "archiveRange": archive_range,
        "sequences": SEQUENCES,
        "imagesLicense": "CC BY-NC 4.0 (DAVIS website Dataset metadata)",
        "authors": "Perazzi et al., CVPR 2016; Pont-Tuset et al., arXiv:1704.00675, 2017",
        "source": "https://davischallenge.org/davis2017/code.html",
        "files": sum(rows, []),
        "scope": (
            "Selected natural footage and provided object masks; not an exhaustive bird detector benchmark"
        ),
    }
    (output / "provenance.json").write_text(json.dumps(provenance, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    fetch(parser.parse_args().out)
