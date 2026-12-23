import json
import runpy
import secrets
from pathlib import Path
from types import SimpleNamespace
from urllib.error import HTTPError

import pytest
from fastapi.testclient import TestClient

from bird_business import bird_finder
from bird_business.app import create_app
from bird_business.config import BusinessSettings
from bird_common.errors import ServiceError

COURSE = Path(__file__).parents[1] / "deploy/course"
GATE = runpy.run_path(str(COURSE / "check-mobile-routes.py"))


def test_release_gate_checks_actual_unauthenticated_application_routes(tmp_path, capsys):
    app = create_app(
        BusinessSettings(
            environment="test",
            database_path=tmp_path / "route.sqlite",
            allow_anonymous=False,
            mobile_signing_key=secrets.token_hex(32),
        )
    )
    with TestClient(app) as client:

        def get(mode, path):
            r = client.get("/api/v1/" + path)
            return r.status_code, r.headers, r.content

        assert "journal/note-answers" not in GATE["WRITES"]
        GATE["check"]("local", get)
        GATE["check"]("proxy", get)
        GATE["compare"](get)
        assert "8220" in capsys.readouterr().out
        with pytest.raises(SystemExit, match="find-birds"):
            GATE["check"]("local", lambda m, p: (404, {}, b"") if "find-birds" in p else get(m, p))


def test_proxy_preserves_media_limits_and_isolates_audio():
    caddy = (COURSE / "campus-8080.caddy").read_text()
    assert "handle /api/v1/audio/readyz {" in caddy
    block = caddy.split("handle /api/v1/audio/readyz {")[1].split("}")[0]
    assert "rewrite * /readyz" in block and "reverse_proxy 127.0.0.1:8220" in block
    assert "@ready path /readyz /api/v1/vision/readyz" in caddy
    clips = "/api/v1/community/clips/audio /api/v1/community/clips/video"
    assert "@clips path " + clips in caddy
    assert "max_size 17MiB" in caddy.split("request_body @clips {")[1].split("}")[0]
    assert clips in caddy.split("@other not path ")[1].splitlines()[0]
    cover = "/api/v1/community/account/showcase/cover"
    assert cover in caddy.split("@media path ")[1].splitlines()[0].split()
    assert cover in caddy.split("@other not path ")[1].splitlines()[0].split()
    assert "max_size 25MiB" in caddy.split("request_body @media {")[1].split("}")[0]
    assert "max_size 7MB" in caddy and "max_size 11MiB" in caddy


@pytest.mark.parametrize(
    ("status", "code", "expected"),
    [
        (400, "PROVIDER_INPUT", 502),
        (401, "PROVIDER_AUTH", 503),
        (403, "PROVIDER_AUTH", 503),
        (404, "MODEL_UNAVAILABLE", 503),
        (429, "RATE_LIMITED", 429),
        (503, "FINDER_PROVIDER", 502),
        (0, "TIMEOUT", 504),
    ],
)
def test_finder_native_workspace_and_redacted_errors(monkeypatch, status, code, expected):
    config = BusinessSettings(trip_workspace="llm-sandbox", trip_api_key="controlled-secret")
    calls = []

    def open_request(req, timeout):
        calls.append(req.full_url)
        assert req.headers["Authorization"] == "Bearer controlled-secret"
        assert json.loads(req.data)["parameters"]["search_options"]["enable_source"]
        if status == 0:
            raise TimeoutError("sensitive")
        raise HTTPError(req.full_url, status, "sensitive", {}, None)

    monkeypatch.setattr(bird_finder, "build_opener", lambda _: SimpleNamespace(open=open_request))
    with pytest.raises(ServiceError) as failure:
        bird_finder.provider_search(config, {})
    assert calls == [
        "https://llm-sandbox.cn-beijing.maas.aliyuncs.com/api/v1/services/aigc/text-generation/generation"
    ]
    assert (failure.value.code, failure.value.status_code) == (code, expected)
    assert "sensitive" not in str(failure.value)


def test_loopback_is_opt_in_and_does_not_expose_the_rest_of_the_api(monkeypatch, tmp_path):
    dev = runpy.run_path(str(COURSE.parents[1] / "scripts/writing_dev.py"))
    for field in ("TRIP_API_KEY", "QWEN_API_KEY"):
        monkeypatch.setenv("BIRD_BUSINESS_" + field, "")
    with pytest.raises(SystemExit):
        dev["create_local"](tmp_path)
    monkeypatch.setenv("BIRD_BUSINESS_QWEN_API_KEY", "controlled")
    app = dev["create_local"](tmp_path)
    with TestClient(app, base_url="http://" + dev["HOST"], client=("127.0.0.1", 6000)) as c:
        marker = {"X-Bird-DevTools": "writing"}
        url = dev["SESSION"]
        assert c.post(url).status_code == 403
        for extra in ({"origin": "https://example.org"}, {"host": "example.org"}):
            assert c.post(url, headers=marker | extra).status_code == 404
        reply = c.post(url, headers=marker)
        assert reply.headers["cache-control"] == "no-store"
        assert "controlled" not in reply.text
        c.headers["Authorization"] = "Bearer " + reply.json()["access_token"]
        assert c.get("/api/v1/journal/capabilities").json()["configured"] is True
        assert c.get("/api/v1/community/clips/capabilities").status_code == 404
        assert c.post("/api/v1/journal/note-answers", json={}).status_code == 404
        assert c.get("/admin/").status_code == 404
        assert c.get("/openapi.json").status_code == 404


def test_shared_trip_key_uses_explicit_writing_workspace(monkeypatch):
    from io import BytesIO

    from bird_business import trip_harness

    base = "https://llm-explicit.cn-beijing.maas.aliyuncs.com/compatible-mode/v1"
    config = BusinessSettings(qwen_base_url=base, qwen_api_key="test")
    observed = []

    def open_request(request, timeout):
        observed.append(request.full_url)
        return BytesIO(b'{"choices":[{"finish_reason":"stop","message":{"content":"ok"}}]}')

    monkeypatch.setattr(trip_harness, "build_opener", lambda _: SimpleNamespace(open=open_request))
    assert trip_harness.cloud_chat(config, {}, 10)["content"] == "ok"
    assert observed == [base + "/chat/completions"]


def test_compare_keeps_every_route_and_does_not_print_body_or_connection_details(capsys):
    import ssl

    calls = []

    def get(mode, route):
        calls.append((mode, route))
        if "find-birds" in route:
            return 404, {}, b"private_data"
        if mode == "proxy" and "clips" in route:
            raise ssl.SSLError("private_data")
        if mode == "local" and "studio" in route:
            raise OSError("private_data")
        if route in GATE["READS"]:
            return 401, {"Content-Type": "application/json"}, b"private_data"
        return 405, {"Allow": "POST"}, b"private_data"

    with pytest.raises(SystemExit) as error:
        GATE["compare"](get)
    assert error.value.code == 1
    assert len(calls) == 2 * len(GATE["READS"] + GATE["WRITES"])
    out = capsys.readouterr().out
    assert "private_data" not in out
    assert "find-birds-capabilities | 404 | 404 | 先核对业务" in out
    assert "clips/capabilities | 401 | TLS | 检查代理" in out
    assert "studio/capabilities | 连接失败 | 401 | 核对代理" in out
    assert "journal/suggestions | 405 | 405 | 符合预期" in out
