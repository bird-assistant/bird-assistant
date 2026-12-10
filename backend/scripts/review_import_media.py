"""Exercise compiled import transport/parser with real HTTP and a local CPU model.

Media manifests identify licensed local diagnostic inputs. They contain no user data.
Photo species classification stays disabled; detector presence is separate evidence.
"""

import argparse
import hashlib
import json
import socket
import subprocess
import tempfile
import threading
import time
from pathlib import Path

import uvicorn


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--client-root", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--weights", type=Path, required=True)
    parser.add_argument("--labels", type=Path)
    parser.add_argument("--kind", choices=["photo", "audio"], required=True)
    args = parser.parse_args()
    if args.kind == "photo":
        import torch

        from bird_vision.app import create_app
        from bird_vision.config import Settings

        torch.set_num_threads(2)
        app = create_app(
            Settings(
                environment="test",
                detector_backend="yolo",
                tracker_backend="bytetrack",
                model_path=args.weights.resolve(),
                species_backend="disabled",
                species_live_occurrence_enabled=False,
                device="cpu",
                warmup_on_start=False,
            )
        )
    else:
        from bird_audio.app import create_app
        from bird_audio.config import AudioSettings

        app = create_app(
            AudioSettings(
                environment="test",
                engine_backend="birdnet",
                model_path=args.weights.resolve(),
                labels_path=args.labels.resolve(),
            )
        )
    manifest = json.loads(args.manifest.read_text())
    with tempfile.TemporaryDirectory(prefix="bird-import-http-") as folder:
        root = Path(folder)
        sock = socket.socket()
        sock.bind(("127.0.0.1", 0))
        origin = "http://127.0.0.1:" + str(sock.getsockname()[1])
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(500):
                if server.started:
                    break
                time.sleep(0.02)
            if not server.started:
                raise RuntimeError("local model service did not start")
            for item in manifest["cases"]:
                item["sha256"] = hashlib.sha256(Path(item["path"]).read_bytes()).hexdigest()
            fixture = root / "fixture.json"
            fixture.write_text(
                json.dumps(
                    {**manifest, "origin": origin, "kind": args.kind, "output": str(args.output.resolve())}
                )
            )
            subprocess.run(
                ["node", "tests/helpers/import-media-http-04101.cjs", str(fixture)],
                cwd=args.client_root,
                check=True,
            )
        finally:
            server.should_exit = True
            thread.join(timeout=10)


if __name__ == "__main__":
    main()
