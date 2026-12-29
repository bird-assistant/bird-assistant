"""Optionally pass synthetic browser requests to the native client integration test."""
import json
import os
from pathlib import Path


def capture(name, payload):
    target = os.environ.get("YUJI_WRITING_CASES")
    if not target:
        return
    folder = Path(target)
    folder.mkdir(exist_ok=True, parents=True)
    payload.pop("owner", None)
    (folder / (name + ".json")).write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
