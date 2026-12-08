"""Compiled Finder client and readiness GETs against a real controlled loopback service."""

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

import httpx
import uvicorn

from bird_business.app import create_app
from bird_business.config import BusinessSettings


def controlled_search(_settings, context):
    park = context["candidatePlaces"][0]
    return {
        "output": {
            "choices": [
                {
                    "finish_reason": "stop",
                    "message": {
                        "content": json.dumps(
                            {
                                "summary": "受控HTTP样本，非真实检索。缺少当前本地鸟况。",
                                "items": [
                                    {
                                        "name": park["name"],
                                        "candidateId": park["id"],
                                        "speciesIds": ["duck"],
                                        "reason": "一般水域生境仅供踏查。",
                                        "timing": "出发前核对天气。",
                                        "uncertainty": "没有当日目击证明。",
                                        "sourceIndices": [1],
                                        "evidence": [
                                            {
                                                "kind": "habitat",
                                                "text": "一般生境，非本地出现证明。",
                                                "speciesIds": ["duck"],
                                                "sourceIndices": [1],
                                            }
                                        ],
                                    }
                                ],
                            },
                            ensure_ascii=False,
                        )
                    },
                }
            ],
            "search_info": {
                "search_results": [
                    {
                        "index": 1,
                        "url": "https://example.org/controlled-habitat",
                        "title": "受控HTTP资料样本",
                        "site_name": "受控样本",
                    }
                ]
            },
        }
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--client-root", type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="bird-finder-http-") as folder:
        root = Path(folder)
        app = create_app(
            BusinessSettings(
                database_path=root / "finder.sqlite",
                allow_anonymous=False,
                mobile_signing_key="f" * 64,
                qwen_api_key="controlled-not-provider-key",
                wechat_app_id="",
                wechat_app_secret="",
                trip_api_key="",
                journal_web_origin="https://example.org",
                post_clips_enabled=True,
                journal_movie_enabled=True,
            )
        )
        calls = []

        def upstream(settings, context):
            calls.append(context)
            return controlled_search(settings, context)

        app.state.bird_finder_upstream = upstream
        sock = socket.socket()
        sock.bind(("127.0.0.1", 0))
        origin = "http://127.0.0.1:" + str(sock.getsockname()[1])
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        with patch("bird_business.bird_finder.weather_at", return_value={"available": False}):
            thread.start()
            try:
                for _ in range(200):
                    if server.started:
                        break
                    time.sleep(0.02)
                if not server.started:
                    raise RuntimeError("controlled service did not start")
                with app.state.community.transaction() as db:
                    db.execute(
                        "INSERT INTO taxa VALUES(?,?,?,?,?,?,?)",
                        (
                            "duck",
                            "Aix galericulata",
                            "鸳鸯",
                            "Mandarin Duck",
                            "Anatidae",
                            0,
                            "fixture",
                        ),
                    )
                users = []
                with httpx.Client(base_url=origin, trust_env=False) as client:
                    for i in range(2):
                        token = app.state.auth.issue("finder-http-device-" + str(i))
                        response = client.put(
                            "/api/v1/community/account",
                            headers={
                                "Authorization": "Bearer " + token,
                            },
                            json={
                                "handle": "finderfixture" + str(i + 1),
                                "nickname": "找鸟核对" + str(i + 1),
                            },
                        )
                        response.raise_for_status()
                        users.append({"id": response.json()["id"], "token": token})
                fixture = root / "fixture.json"
                fixture.write_text(json.dumps({"origin": origin, "users": users}))
                subprocess.run(
                    ["node", "tests/helpers/finder-http-0491.cjs"],
                    cwd=args.client_root,
                    env={**os.environ, "BIRD_FINDER_FIXTURE_FILE": str(fixture)},
                    check=True,
                )
                assert len(calls) == 3, "cache, account or window separation changed"
                assert [c["sourceWindow"] for c in calls] == ["all", "recent30", "recent30"]
                assert all(c["originPrecision"] == "approximately-10km" for c in calls)
                print(json.dumps({"controlledProviderCalls": len(calls), "externalProviders": False}))
            finally:
                server.should_exit = True
                thread.join(timeout=10)
                sock.close()


if __name__ == "__main__":
    main()
