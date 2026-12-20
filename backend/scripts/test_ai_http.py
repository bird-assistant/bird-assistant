"""Run compiled mobile clients against the real API with synthetic WeChat and Qwen edges."""

import argparse
import base64
import json
import os
import secrets
import socket
import subprocess
import tempfile
import threading
import time
from contextlib import ExitStack
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.error import HTTPError

import uvicorn
from PIL import Image
from test_finder_http import controlled_search

from bird_business.app import create_app
from bird_business.config import BusinessSettings


def exercise(client):
    with tempfile.TemporaryDirectory(prefix="bird-synthetic-") as folder, ExitStack() as stack:
        root = Path(folder)
        app = create_app(
            BusinessSettings(
                _env_file=None,
                environment="test",
                database_path=root / "mock.sqlite",
                allow_anonymous=False,
                mobile_signing_key=secrets.token_hex(32),
                trip_workspace="llm-controlled",
                qwen_api_key="fixture-no-access",
                wechat_app_id="fixture",
                wechat_app_secret="synthetic",
                qwen_base_url="https://llm-controlled.cn-beijing.maas.aliyuncs.com/compatible-mode/v1",
                qwen_text_model="qwen-plus",
                qwen_model="qwen3-vl-plus",
                qwen_asr_model="qwen3-asr-flash",
                qwen_daily_requests=40,
                chat_template_id="",
            )
        )
        calls = []
        attempts = []
        colors = [(205, 42, 32), (12, 175, 53), (27, 55, 175), (180, 121, 55)]

        def synthetic_jpeg(color):
            photo = BytesIO()
            Image.new("RGB", (96, 64), color).save(photo, format="JPEG")
            return base64.b64encode(photo.getvalue()).decode()

        def wechat(_url, timeout):
            calls.append("login")
            return BytesIO(b'{"openid":"synthetic"}')

        def provider(req, timeout):
            assert req.full_url == (
                "https://llm-controlled.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions"
            )
            assert req.headers["Authorization"] == "Bearer fixture-no-access"
            payload = json.loads(req.data)
            if payload.get("response_format") == {"type": "json_object"}:
                # Model Studio requires this keyword in a message, regardless of user input.
                assert "json" in payload["messages"][0]["content"].lower()
            model = payload["model"]
            calls.append(model)
            content = payload["messages"][-1]["content"]
            if model == "qwen3-asr-flash":
                audio = base64.b64decode(content[0]["input_audio"]["data"].split(",")[1])
                assert audio[:4] == b"RIFF" and audio[8:12] == b"WAVE" and len(audio) == 38444
                answer = "受控语音样本"
            elif isinstance(content, str) and "instructions" in content:
                brief = json.loads(content)
                assert brief["elements"][0]["id"] == "text1"
                answer = json.dumps(
                    {
                        "summary": "受控修改",
                        "warnings": [],
                        "changes": [{"kind": "text", "id": "text1", "body": "河边有鸟，种类待定。"}],
                    }
                )
            else:
                brief = json.loads(content[0]["text"])
                if brief["prompt"] == "AUTH_REJECT":
                    raise HTTPError(req.full_url, 403, "secret-provider-error", {}, None)
                if brief["prompt"] == "THROTTLE":
                    raise HTTPError(req.full_url, 429, "secret-provider-error", {}, None)
                answer = {
                    "title": "受控样本",
                    "body": "有一只鸟，种类待定。",
                    "design": {"style": "nature", "variant": 1},
                }
                if model == "qwen3-vl-plus":
                    uri = content[1]["image_url"]["url"]
                    assert uri.startswith("data:image/jpeg;base64,") and "wxfile" not in str(payload)
                    assert Image.open(BytesIO(base64.b64decode(uri.split(",")[1]))).size == (96, 64)
                    if brief["purpose"].startswith("论坛"):
                        assert brief["evidenceMode"] == "selected_images" and len(content) == 3
                        assert brief["selectedPictures"] == [
                            {"id": "photo-1", "label": "实拍照片"},
                            {"id": "cover-3", "label": "手帐中的观察照片和文字"},
                        ]
                        assert "private" not in str(brief) and "hidden" not in str(brief)
                        for index, channel in [(1, 1), (2, 2)]:
                            encoded = content[index]["image_url"]["url"].split(",")[1]
                            pixel = Image.open(BytesIO(base64.b64decode(encoded))).getpixel((5, 5))
                            assert pixel[channel] > 100 and pixel[channel] == max(pixel)
                        answer["body"] = "第一张图里，照片是绿色，手帐首页是蓝色。"
                    elif len(content) == 5:
                        ids = [item["id"] for item in brief["selectedPictures"]]
                        assert len(set(ids)) == len(ids) == 4
                        prompt = json.loads(brief["prompt"])
                        assert prompt["layoutPlan"]["detailPages"]
                        assert bool(prompt.get("compact")) == bool(attempts)
                        assert not attempts or attempts[0] == ids
                        for item, color in zip(content[1:], colors, strict=True):
                            raw = base64.b64decode(item["image_url"]["url"].split(",")[1])
                            with Image.open(BytesIO(raw)) as photo:
                                assert photo.size == (96, 64)
                                pixel = photo.getpixel((5, 5))
                                assert all(abs(a - b) < 8 for a, b in zip(pixel, color, strict=True))
                        attempts.append(ids)
                        answer["captions"] = [
                            {"id": key, "text": f"观察{i}", "note": f"笔记{i}。"} for i, key in enumerate(ids)
                        ]
                        # Require an explicit retry after a single wrong photo reference.
                        if len(attempts) == 1:
                            answer["captions"][2]["id"] = "unselected"
                    else:
                        answer["design"].update(
                            prints=[{"id": "photo-1", "size": 88, "rotation": -2, "anchor": "end"}],
                            lead="photo-1",
                            layout="side",
                            tilt=2,
                            ink="#19473e",
                            paper="mist",
                            font="serif",
                        )
                        answer["captions"] = [{"id": "photo-1", "text": "测试图"}]
                if brief["prompt"] == "WRONG_PHOTO":
                    answer["captions"] = [{"id": "unrequested", "text": "错误引用"}]
                answer = json.dumps(answer)
            data = {"choices": [{"finish_reason": "stop", "message": {"content": answer}}]}
            return BytesIO(json.dumps(data).encode())

        stack.enter_context(patch("bird_common.mobile_auth.urlopen", wechat))
        for module in ("writing", "transcription", "journal_assist"):
            stack.enter_context(
                patch(f"bird_business.{module}.build_opener", lambda _: SimpleNamespace(open=provider))
            )

        def plan(*_args):
            calls.append("trip")
            return {
                "content": json.dumps(
                    {
                        "answer": "仅供公园踏查，未取得对应时段的天气。",
                        "destinations": ["P1"],
                        "sources": ["P1", "W0"],
                        "stages": [],
                    }
                ),
                "usage": {"total_tokens": 42},
            }

        def search(settings, context):
            calls.append("finder")
            # Use the catalogue ID resolved from the actual HTTP search result.
            assert context["targets"][0]["name"] == "鸳鸯"
            envelope = controlled_search(settings, context)
            message = envelope["output"]["choices"][0]["message"]
            value = json.loads(message["content"])
            for row in value["items"]:
                row["speciesIds"] = [context["targets"][0]["id"]]
                for claim in row["evidence"]:
                    claim["speciesIds"] = row["speciesIds"]
            message["content"] = json.dumps(value)
            return envelope

        app.state.bird_finder_upstream = search
        stack.enter_context(patch("bird_business.trip_harness.cloud_chat", plan))
        for module in ("bird_finder", "trip_evidence"):
            stack.enter_context(
                patch(f"bird_business.{module}.weather_at", return_value={"available": False, "hours": []})
            )
        sock = stack.enter_context(socket.socket())
        sock.bind(("127.0.0.1", 0))
        server = uvicorn.Server(uvicorn.Config(app, log_level="error"))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(300):
                if server.started:
                    break
                time.sleep(0.02)
            assert server.started
            cover = BytesIO()
            Image.new("RGB", (96, 64), "blue").save(cover, format="JPEG")
            jpeg = BytesIO()
            Image.new("RGB", (96, 64), "green").save(jpeg, format="JPEG")
            subprocess.run(
                ["node", "tests/helpers/ai-stack-04127.cjs"],
                cwd=client,
                timeout=90,
                check=True,
                env={
                    **os.environ,
                    "BIRD_FOUR": json.dumps([synthetic_jpeg(c) for c in colors]),
                    "BIRD_LOCAL_PORT": str(sock.getsockname()[1]),
                    "BIRD_COVER_JPEG": base64.b64encode(cover.getvalue()).decode(),
                    "BIRD_SYNTHETIC_JPEG": base64.b64encode(jpeg.getvalue()).decode(),
                },
            )
            assert len(attempts) == 2
            assert calls == [
                "login",
                "qwen-plus",
                "qwen3-vl-plus",
                "qwen3-vl-plus",
                "qwen3-vl-plus",
                "qwen3-vl-plus",
                "qwen3-asr-flash",
                "qwen-plus",
                "qwen-plus",
                "qwen-plus",
                "login",
                "qwen-plus",
                "qwen-plus",
                "finder",
                "trip",
            ], calls
            print(json.dumps({"edges": calls, "externalNetwork": False}))
        finally:
            server.should_exit = True
            thread.join(timeout=10)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--client-root", type=Path, required=True)
    exercise(parser.parse_args().client_root)
