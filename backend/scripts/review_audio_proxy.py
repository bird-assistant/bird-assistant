"""Exercise the shipped audio-readiness location with a real local Nginx process.

The audio upstream is controlled; this is route integration, not model or hosted
service acceptance. No credentials, original audio or production writes are used.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def review(binary: Path, template: Path) -> dict:
    state = {"ready": True, "paths": []}

    class Audio(BaseHTTPRequestHandler):
        def do_GET(self):
            state["paths"].append(self.path)
            if self.path != "/readyz":
                self.send_error(404)
                return
            body = json.dumps(
                {
                    "status": "ready" if state["ready"] else "not_ready",
                    "models": [{"name": "controlled-audio", "ready": state["ready"]}],
                }
            ).encode()
            self.send_response(200 if state["ready"] else 503)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_args):
            pass

    upstream = ThreadingHTTPServer(("127.0.0.1", 0), Audio)
    thread = threading.Thread(target=upstream.serve_forever, daemon=True)
    thread.start()
    process = None
    rows = []
    try:
        with tempfile.TemporaryDirectory(prefix="bird-audio-proxy-") as directory:
            root = Path(directory)
            (root / "logs").mkdir()
            (root / "empty").mkdir()
            with socket.socket() as probe:
                probe.bind(("127.0.0.1", 0))
                port = probe.getsockname()[1]
            locations = template.read_text().replace("127.0.0.1:8220", f"127.0.0.1:{upstream.server_port}")
            config = root / "nginx.conf"
            config.write_text(
                "pid nginx.pid; error_log stderr warn; events {worker_connections 32;} "
                "http {access_log off; map $http_upgrade $connection_upgrade "
                "{default upgrade; '' close;} server {listen 127.0.0.1:"
                + str(port)
                + "; "
                + locations
                + "\nlocation / {root "
                + str(root / "empty")
                + ";}}}"
            )
            command = [str(binary.resolve()), "-p", str(root) + "/", "-c", str(config)]
            syntax = subprocess.run(command + ["-t"], capture_output=True, timeout=10)
            if syntax.returncode:
                raise RuntimeError(syntax.stderr.decode()[:1500])
            process = subprocess.Popen(
                command + ["-g", "daemon off; master_process off;"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
            )
            origin = f"http://127.0.0.1:{port}"
            for _ in range(100):
                if process.poll() is not None:
                    raise RuntimeError(process.stderr.read().decode()[:1000])
                try:
                    with socket.create_connection(("127.0.0.1", port), timeout=0.1):
                        break
                except OSError:
                    time.sleep(0.02)
            for ready in [True, False]:
                state["ready"] = ready
                try:
                    response = urllib.request.urlopen(origin + "/api/v1/audio/readyz", timeout=3)
                except urllib.error.HTTPError as error:
                    response = error
                with response:
                    raw = response.read().decode()
                    try:
                        body = json.loads(raw)
                    except ValueError:
                        body = None
                    rows.append({"upstreamReady": ready, "status": response.code, "body": body})
            process.terminate()
            process.wait(timeout=5)
    finally:
        if process is not None and process.poll() is None:
            process.kill()
            process.wait(timeout=5)
        upstream.shutdown()
        upstream.server_close()
        thread.join(timeout=2)
    passed = [row["status"] for row in rows] == [200, 503] and state["paths"] == [
        "/readyz",
        "/readyz",
    ]
    return {
        "scope": "Real local Nginx with controlled audio upstream; no hosted/model acceptance",
        "templateSha256": hashlib.sha256(template.read_bytes()).hexdigest(),
        "rows": rows,
        "upstreamPaths": state["paths"],
        "passed": passed,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--nginx", required=True, type=Path)
    parser.add_argument("--template", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    result = review(args.nginx, args.template)
    args.output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
