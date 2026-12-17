"""Real Caddy against disposable loopback listeners. Does not require production TLS or an account."""

import argparse
import http.client
import json
import os
import subprocess
import tempfile
import threading
import time
from contextlib import ExitStack
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Sink(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):  # noqa: N802
        remaining = int(self.headers.get("Content-Length", 0))
        while remaining:
            chunk = self.rfile.read(min(65536, remaining))
            if not chunk:
                return
            remaining -= len(chunk)
        encoded = json.dumps([self.server.label, self.path]).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    do_POST = do_GET


def check(binary):
    source = Path(__file__).resolve().parents[1] / "deploy/course"
    site = (source / "campus-8080.caddy").read_text()
    upstream = (source / "campus-gpu-direct.caddy").read_text()
    with ExitStack() as stack:
        work = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        for port, name in [(8200, "business"), (8220, "audio"), (8210, "photo"), (18000, "vision")]:
            server = stack.enter_context(ThreadingHTTPServer(("127.0.0.1", 0), Sink))
            server.label = name
            threading.Thread(target=server.serve_forever, daemon=True).start()
            stack.callback(server.shutdown)
            site = site.replace(":" + str(port), ":" + str(server.server_port))
            upstream = upstream.replace(":" + str(port), ":" + str(server.server_port))
        with ThreadingHTTPServer(("127.0.0.1", 0), Sink) as reserve:
            listen = reserve.server_port
        site = site.replace("api.auroraliu.cn:8080, api.auroraliu.cn", f"http://127.0.0.1:{listen}")
        site = site.replace("import /etc/caddy/bird-gpu-upstream.caddy", upstream)
        config = work / "Caddyfile"
        config.write_text("{\n admin off\n auto_https off\n}\n" + site)
        proc = subprocess.Popen(
            [binary, "run", "--config", str(config)],
            cwd=work,
            env={**os.environ, "XDG_CONFIG_HOME": str(work), "XDG_DATA_HOME": str(work)},
        )
        try:

            def request(path, size=0, review=False):
                conn = http.client.HTTPConnection("127.0.0.1", listen, timeout=10)
                try:
                    conn.request(
                        "POST" if size else "GET",
                        "/api/v1/" + path,
                        b"x" * size if size else None,
                        {"X-Bird-Photo-Review": "1"} if review else {},
                    )
                    reply = conn.getresponse()
                    body = reply.read()
                    return json.loads(body) if reply.status == 200 else reply.status
                finally:
                    conn.close()

            for _ in range(100):
                if proc.poll() is not None:
                    raise RuntimeError("Caddy did not start")
                try:
                    assert request("audio/readyz") == ["audio", "/readyz"]
                    break
                except ConnectionRefusedError:
                    time.sleep(0.05)
            else:
                raise TimeoutError("Caddy did not become ready")
            assert request("vision/readyz") == ["vision", "/readyz"]
            assert request("vision/analyses", 12, True)[0] == "photo"
            assert request("map/find-birds-capabilities")[0] == "business"
            assert request("journal/suggestions", 128)[0] == "business"
            assert request("community/moderation") == 404
            assert request("audio/analyses", 8 * 1024**2)[0] == "audio"
            for kind in ("audio", "video"):
                assert request("community/clips/" + kind, 16 * 1024**2 + 2048)[0] == "business"
            print("Caddy passed routing, moderation isolation and full-size clip envelopes")
        finally:
            proc.terminate()
            proc.wait(timeout=10)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--caddy", default="caddy")
    check(parser.parse_args().caddy)
