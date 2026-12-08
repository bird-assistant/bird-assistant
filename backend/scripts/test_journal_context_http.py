"""Real loopback service exercised by the compiled journal controller; controlled provider only."""

import argparse
import json
import os
import socket
import subprocess
import tempfile
import threading
import time
from pathlib import Path
from unittest.mock import patch

import uvicorn

from bird_business.app import create_app
from bird_business.config import BusinessSettings


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--client-root", type=Path, required=True)
    parser.add_argument("--goals", action="store_true")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="bird-context-http-") as folder:
        root = Path(folder)
        app = create_app(
            BusinessSettings(
                database_path=root / "context.sqlite",
                allow_anonymous=False,
                mobile_signing_key="c" * 64,
                qwen_api_key="controlled-not-provider-key",
                qwen_daily_requests=100,
            )
        )
        calls = []

        def upstream(_settings, brief):
            calls.append(brief)
            if brief.instructions == "DELAY_CONTROLLED_REPLY":
                time.sleep(0.15)
            target = (
                next(e for e in brief.elements if e.role == "heading")
                if brief.goal
                else next(e for e in brief.elements if e.type == "text")
            )
            change = (
                {"kind": "text", "id": target.id, "body": "沿水岸继续记录，鸟种仍待确认。"}
                if brief.includeText
                else {"kind": "textStyle", "id": target.id, "part": "title", "style": {"textAlign": "center"}}
            )
            result = {"summary": "受控HTTP建议，非真实AI输出。", "warnings": [], "changes": [change]}
            if brief.goal:
                if brief.goal.task == "bilingual":
                    change["body"] = "鸟种仍待确认。\nSpecies remains unconfirmed."
                if brief.instructions == "OVERLONG_GOAL_OUTPUT":
                    change["body"] = "🦉" * 121
                if brief.instructions == "CHANGED_GOAL_TYPOGRAPHY":
                    result["changes"] = [
                        {"kind": "textStyle", "id": target.id, "part": "body", "style": {"fontSize": 16}}
                    ]
            if brief.version >= 2:
                result["explanations"] = [
                    {
                        "index": 0,
                        "reason": "保留本次补充说明中的不确定性。",
                        "sources": ["foreign"]
                        if brief.instructions == "INVALID_REFERENCE_OUTPUT"
                        else ["goal", "element:" + target.id]
                        if brief.goal
                        else ["instructions", "notes", "page-1"],
                    }
                ]
            return result

        sock = socket.socket()
        sock.bind(("127.0.0.1", 0))
        origin = "http://127.0.0.1:" + str(sock.getsockname()[1])
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(200):
                if server.started:
                    break
                time.sleep(0.02)
            if not server.started:
                raise RuntimeError("controlled service did not start")
            # Lifespan installs production defaults, so bind the fixture after startup completes.
            app.state.journal_assist_upstream = upstream
            assert app.state.journal_assist_upstream is upstream
            fixture = root / "fixture.json"
            fixture.write_text(
                json.dumps(
                    {
                        "origin": origin,
                        "tokens": [app.state.auth.issue("context-controlled-" + str(i)) for i in range(2)],
                    }
                )
            )
            # The only allowed upstream is the in-process synthetic fixture above. Any accidental
            # use of the real provider's HTTP client fails before opening a network connection.
            with patch(
                "bird_business.journal_assist.build_opener",
                side_effect=AssertionError("external provider network is forbidden in this test"),
            ):
                subprocess.run(
                    [
                        "node",
                        "tests/helpers/journal-goals-http-0493.cjs"
                        if args.goals
                        else "tests/helpers/journal-context-http-0492.cjs",
                    ],
                    cwd=args.client_root,
                    env={**os.environ, "BIRD_CONTEXT_FIXTURE_FILE": str(fixture)},
                    check=True,
                )
            # An aborted loopback request may be cancelled before the server accepts its bytes.
            assert len(calls) in ({9, 10} if args.goals else {5, 6}), (
                "unexpected provider count or silent retry"
            )
            assert sum(b.version == 1 for b in calls) == 1
            print(json.dumps({"controlledProviderCalls": len(calls), "externalProviders": False}))
        finally:
            server.should_exit = True
            thread.join(timeout=10)
            sock.close()


if __name__ == "__main__":
    main()
