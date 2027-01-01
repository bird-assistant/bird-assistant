"""After build.py, set JSON_JAR to org.json and run with the backend test environment.

Use the production Java sign-in code with a disposable FastAPI database. The
host JVM needs a substitute for Android's image cache and Activity wrapper.
Only the temporary Community.java copy points at loopback. No device, real
WeChat identity, outside network or production database is used.
"""

import os
import json
import re
import secrets
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from bird_business.app import create_app
from bird_business.import_community import DATASET, snapshot
from bird_business.config import BusinessSettings
from fastapi.testclient import TestClient

ANDROID = Path(__file__).resolve().parents[2]
ROOT = "/api/v1/community/"


def seed_public_map(store):
    """Two distinct public cells, crossing the 80-row Android page boundary."""
    base = {
        "datasetKey": DATASET, "occurrenceStatus": "DETECTED",
        "species": "Passer montanus", "eventDate": "2026-11-01",
        "decimalLatitude": 39.91471, "decimalLongitude": 116.39937,
        "coordinateUncertaintyInMeters": 30,
        "license": "https://creativecommons.org/publicdomain/zero/1.0/",
    }
    first = [dict(base, key=k) for k in range(101, 194)]
    second = [dict(base, key=k, decimalLongitude=116.66,
                   datasetKey="6ff8b3b0-ef0f-4f79-a310-5a5615c6aa0b") for k in range(194, 198)]
    withheld = dict(base, key=198, informationWithheld="sensitive")
    assert snapshot(store, first + second + [withheld]) == 97


def compile_client(folder):
    sdk = Path(os.getenv("ANDROID_HOME", str(Path.home() / "Android/Sdk")))
    android_jar = os.getenv(
        "ANDROID_JAR", str(sdk / "platforms/android-35/android.jar")
    )
    classes = os.getenv("APP_CLASSES", str(ANDROID / ".build/classes"))
    classpath = os.pathsep.join(
        [str(folder), classes, os.environ["JSON_JAR"], android_jar]
    )
    src = ANDROID / "src"
    community, count = re.subn(
        r'static final String ORIGIN="[^"]+";',
        'static final String ORIGIN=System.getProperty("loopback");',
        (src / "Community.java").read_text(encoding="utf8"),
    )
    if count != 1:
        raise ValueError("Cannot isolate API origin")
    (folder / "Community.java").write_text(community, encoding="utf8")
    main = (src / "Main.java").read_text(encoding="utf8")
    start = main.index("    static byte[] read(InputStream")
    end = main.index("\n    }", start) + 6
    (folder / "Main.java").write_text(
        "package cn.yuji.field; import java.io.*; class Main { android.content.ContentResolver getContentResolver(){throw new AssertionError();} File getCacheDir(){throw new AssertionError();}\n"
        + main[start:end]
        + "\n}",
        encoding="utf8",
    )
    (folder / "LruCache.java").write_text(
        """
package android.util;
public class LruCache<K,V> {
    public LruCache(int cap) {}
    protected int sizeOf(K key, V value) { return 1; }
    public void evictAll() {}
    public int maxSize() { return 1; }
    public V get(K key) { return null; }
    public V put(K key, V value) { return null; }
}
""",
        encoding="utf8",
    )
    subprocess.run(
        [
            "javac",
            "-encoding",
            "UTF-8",
            "-cp",
            classpath,
            "-d",
            folder,
            *folder.glob("*.java"),
            src / "Social.java",
            src / "ChatStream.java",
            src / "CloudFrame.java",
            src / "JournalMovie.java",
            src / "BookFile.java",
            src / "AccountArchive.java",
            src / "ShelfImport.java",
            src / "DiscussionMedia.java",
            Path(__file__).with_name("SocialSessionTest.java"),
        ],
        check=True,
    )
    return classpath


def exercise(client, app, classpath):
    rotations = []

    class Bridge(BaseHTTPRequestHandler):
        def forward(self):
            if self.path == ROOT + "android/auth/refresh":
                rotations.append(1)
            headers = {
                k: v
                for k, v in self.headers.items()
                if k.lower() in {"authorization", "content-type", "x-sync-owner", "x-frame-id"}
            }
            body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            if self.path == ROOT + "realtime/events":
                # Use the real authenticated subscriber handshake. A finite
                # stream allows TestClient to return before closing the socket.
                assert self.headers["Accept"] == "text/event-stream"
                result = client.get(self.path + "?once=1", headers=headers)
                result.raise_for_status()
                self.send_response(result.status_code)
                self.send_header("Content-Type", result.headers["content-type"])
                self.end_headers()
                self.wfile.write(result.content)
                self.wfile.write(b': keepalive\r\n\r\nevent: chat.message\ndata: {"type":"chat.message",'
                                 b'"kind":"group","room":"group_' + b'f' * 32 + b'","body":"untrusted"}\n\n')
                return
            result = client.request(
                self.command, self.path, headers=headers, content=body
            )
            self.send_response(result.status_code)
            self.send_header("Content-Length", str(len(result.content)))
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(result.content)

        do_POST = do_DELETE = do_GET = do_PUT = forward

        def log_message(self, *args):
            pass

    headers = {
        "Authorization": "Bearer " + app.state.auth.issue("existing-local-wechat")
    }
    client.put(
        ROOT + "account",
        headers=headers,
        json={"handle": "oldbird99", "nickname": "老鸟友"},
    ).raise_for_status()
    original = client.get(ROOT + "account", headers=headers).json()["id"]
    with HTTPServer(("127.0.0.1", 0), Bridge) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        command = [
            "java",
            "-cp",
            classpath,
            f"-Dloopback=http://127.0.0.1:{server.server_port}",
            "cn.yuji.field.SocialSessionTest",
        ]
        try:
            with subprocess.Popen(
                command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True
            ) as process:
                timer = threading.Timer(50, process.kill)
                timer.start()
                try:
                    process.stdin.write(
                        secrets.token_hex(15) + "X7!\n" + original + "\n"
                    )
                    for steps in [
                        ("register", "login", "login", "renew", "pair"),
                        ("adopt", "login"),
                    ]:
                        code = client.post(
                            ROOT + ("android/binding-code" if steps[0] == "adopt" else "android/link"), headers=headers
                        ).json()["code"]
                        process.stdin.write(code + "\n")
                        process.stdin.flush()
                        for op in steps:
                            if process.stdout.readline().strip() != "OK " + op:
                                raise AssertionError(f"Session failed at {op}")
                    if len(rotations) != 4:
                        raise AssertionError(
                            f"Expected 4 rotations, got {len(rotations)}"
                        )
                    if process.wait(timeout=5):
                        raise AssertionError("Java session test failed")
                finally:
                    timer.cancel()
                    if process.poll() is None:
                        process.kill()
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    with TemporaryDirectory() as temp:
        folder = Path(temp)
        cp = compile_client(folder)
        app = create_app(
            BusinessSettings(
                database_path=folder / "local.sqlite",
                api_keys="local-reviewer",
                trip_api_key="mock-provider-disabled-in-test",
                allow_anonymous=False,
                android_link=True,
                android_recognition=True,
                journal_movie_enabled=True,
                android_native_auth=True,
                mobile_signing_key=secrets.token_hex(32),
            )
        )
        def confirm_question(settings, brief):
            assert len(brief.sources) == 1 and brief.sources[0].title == ""
            assert brief.sources[0].text == "清晨在湖边看到小䴙䴘。"
            return {
                "answer": "记录中提到小䴙䴘。",
                "citations": [{"sourceId": "n1", "quote": "看到小䴙䴘"}],
                "insufficient": False,
                "warnings": [],
            }

        def confirm_speech(settings, wav):
            assert wav[:4] == b"RIFF" and len(wav) == 32044
            return "湖岸"

        sessions = set()
        tracked = os.environ.get("YUJI_TRACKED_TEST") == "1"
        def vision(port, method, path, *args, **kwargs):
            if path == "/readyz":
                return 200, {"status": "ready", "models": [
                    {"name": "inference-runtime", "details": {"frame_result_v1": tracked}}]}
            if path == "/api/v1/vision/sessions":
                assert tracked and json.loads(args[1]) == {"observation_mode":"live","region_code":"CN"}
                assert not sessions, "leaked previous camera session"
                sid = "vs_" + secrets.token_hex(16)
                sessions.add(sid)
                return 201, {"session_id":sid,"region_code":"CN","recommended_frame_interval_ms":2500}
            if method == "DELETE" and path.startswith("/api/v1/vision/sessions/"):
                sessions.remove(path.rsplit("/",1)[1])
                return 204, None
            if path.endswith("/frames?wait_for_result=true"):
                sid = path.split("/")[-2]
                assert sid in sessions and b'name="frame"' in args[1]
                fid = args[1].split(b'name="frame_id"\r\n\r\n')[1].split(b'\r')[0].decode()
                return 200, {"type":"vision.frame.result","session_id":sid,"frame_id":fid,
                             "tracks":[{"visibility":"detected","recognizable":True,
                                        "bbox":{"x1":0.2,"y1":0.2,"x2":0.8,"y2":0.8},
                                        "species":{"state":"candidate","candidates":[
                                          {"common_name_zh":"夜鹭","score_type":"relative_similarity"}]}}]}
            assert path == "/api/v1/vision/analyses" and method == "POST"
            assert b'name="image"' in args[1] and b"\xff\xd8\xff" in args[1]
            assert args[2].startswith("multipart/form-data")
            return 200, {"model": {"ready": True, "backend": "fixture"},
                         "state": "candidate", "candidates": [
                            {"common_name_zh": "夜鹭", "score_type": "relative_similarity"}]}

        with TestClient(app) as client, patch(
            "bird_business.android_recognition._vision_proxy", side_effect=vision
        ), patch(
            "bird_business.trip_evidence.weather_at", return_value={"available": False, "hours": []}
        ), patch("bird_business.trip.run_harness", side_effect=AssertionError("no provider in tests")):
            seed_public_map(app.state.community)
            app.state.journal_assist_upstream = lambda settings, brief: {
                "summary": "提取观察事实",
                "changes": [{"id": brief.elements[0].id, "kind": "text", "body": "两只白鹭觅食。"}],
                "explanations": [{"index": 0, "reason": "保留个体数", "sources": ["goal", "page-1"]}],
            }
            def post_request(settings, brief, images):
                if brief.purpose == "照片说明":
                    assert brief.maxChars == 20 and len(images) == 1
                    return {"body": "停在枝头"}
                if brief.purpose == "论坛：整理鉴定求助":
                    assert len(images) == 2 and "隐去此处" not in brief.prompt
                    return {"title": "清晨辨鸟", "body": "疑似白鹭，请帮忙辨认。"}
                if brief.purpose == "照片手帐":
                    assert settings.qwen_model == "qwen3-vl-plus" and len(images) in (1, 2)
                    assert images[0].startswith("data:image/jpeg;base64,") and brief.images[0].id == "p0"
                    return {"title": "岸边", "body": "白鹭停在岸边。", "design": {"style": "nature", "variant": 1},
                            "captions": [{"id": entry.id, "text": "停留", "note": "水鸟收起了翅膀。"}
                                         for entry in reversed(brief.images)]}
                assert brief.purpose == "论坛：写观鸟分享" and brief.prompt == "白鹭停在岸边。"
                assert not images and settings.qwen_text_model == "qwen-plus"
                return {"title": "岸边", "body": "白鹭停在岸边。", "design": {"variant": 1, "style": "minimal"}}
            app.state.writing_upstream = post_request
            app.state.note_answers_upstream = confirm_question
            app.state.transcription_upstream = confirm_speech
            exercise(client, app, cp)
        print(
            "Passed species, edited/batched observations, cloud camera frames, FFmpeg journal movie roundtrip, trip, replay, follow-up, native restart, rotation, expiry, opt-out, registration, username, email, pairing, adoption, SSE, dictation, note Q&A, custom photos, badges, withdrawal and device revocation"
        )
