"""Server-local whole-book review. Download explicitly; approve an inspected revision only."""

import argparse
import base64
import hashlib
import json
from pathlib import Path
from urllib import request

from bird_business.book_storage import CHUNK, MAX_ARCHIVE, checksum
from bird_business.config import BusinessSettings

ROOT = "http://127.0.0.1:8200/api/v1/community/book-publications"


def fetch(path, headers, body=None):
    data = json.dumps(body).encode() if body is not None else None
    with request.urlopen(request.Request(ROOT + path, headers=headers, data=data), timeout=15) as response:
        raw = response.read(400000)
        if len(raw) >= 400000:
            raise ValueError("review response too large")
        return json.loads(raw)


def download(meta, output, get):
    if not 16 <= meta["bytes"] <= MAX_ARCHIVE or meta["chunkBytes"] != CHUNK:
        raise ValueError("invalid book bounds")
    size, sha = 0, hashlib.sha256()
    # x mode prevents overwriting an existing reviewed file. Keep incomplete output for diagnosis.
    with output.open("xb") as file:
        for index in range(meta["chunks"]):
            part = get(f"/{meta['id']}/review/chunks/{index}")
            raw = base64.b64decode(part["data"], validate=True)
            expected = min(CHUNK, meta["bytes"] - size)
            if part["position"] != index or len(raw) != expected or checksum(raw) != part["checksum"]:
                raise ValueError("review chunk mismatch; do not approve the incomplete file")
            size += len(raw)
            sha.update(raw)
            file.write(raw)
    if size != meta["bytes"] or sha.hexdigest() != meta["sha256"]:
        raise ValueError("review archive mismatch; do not approve")


def main():
    parser = argparse.ArgumentParser(description="整本手帐公开审核，仅供服务器管理员使用")
    parser.add_argument("operation", choices=["list", "download", "approve", "reject"])
    parser.add_argument("book", nargs="?")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--revision")
    parser.add_argument("--sha256")
    parser.add_argument("--reason", default="")
    args = parser.parse_args()
    if args.operation != "list" and (not args.book or not args.book.startswith("book_")):
        parser.error("需要整本 ID")
    if args.operation == "download" and not args.output:
        parser.error("需要 --output 指定新的 .birdjournal 文件；含作者提交的原件")
    if args.operation in {"approve", "reject"} and (not args.revision or not args.sha256):
        parser.error("必须提供已检查版本的 --revision 和 --sha256，不能自动批准当前版本")
    settings = BusinessSettings(_env_file="/etc/bird-assistant/business.env")
    headers = {
        "Authorization": "Bearer " + next(iter(settings.api_key_set)),
        "Content-Type": "application/json",
    }
    if args.operation in {"approve", "reject"}:
        result = fetch(
            "/" + args.book + "/review",
            headers,
            {
                "status": "approved" if args.operation == "approve" else "rejected",
                "revision": args.revision,
                "sha256": args.sha256,
                "reason": args.reason,
            },
        )
    else:
        result = fetch("/moderation/queue", headers)
        if args.operation == "download":
            candidates = result["items"] + [r["book"] for r in result["reports"]]
            meta = next((r for r in candidates if r["id"] == args.book), None)
            if meta is None:
                raise ValueError("此版本已不在待审或举报列表，请重新读取")
            download(meta, args.output, lambda path: fetch(path, headers))
            result = {
                "id": meta["id"],
                "revision": meta["publication"]["revision"],
                "sha256": meta["sha256"],
                "saved": str(args.output),
                "next": "在整本文件阅读器中检查全部页面和媒体后，再明确批准或拒绝。",
            }
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
