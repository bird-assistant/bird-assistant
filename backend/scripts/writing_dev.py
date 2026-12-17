"""Opt-in WeChat DevTools loopback for the actual writing gateway, with an ephemeral identity."""

import secrets
import tempfile
from pathlib import Path

import uvicorn
from fastapi import Request
from fastapi.responses import JSONResponse

from bird_business.app import create_app
from bird_business.config import BusinessSettings
from bird_common.mobile_auth import TTL

HOST = "127.0.0.1:18200"
SESSION = "/dev/writing/session"
ALLOWED = {
    ("POST", SESSION),
    ("GET", "/api/v1/journal/capabilities"),
    ("POST", "/api/v1/journal/suggestions"),
    ("POST", "/api/v1/journal/note-answers"),
    ("POST", "/api/v1/journal/edit-suggestions"),
}


def create_local(folder):
    settings = BusinessSettings(
        _env_file=None,
        environment="development",
        database_path=Path(folder) / "devtools.db",
        mobile_signing_key=secrets.token_hex(32),
        api_keys="",
        allow_anonymous=False,
        wechat_app_id="",
        wechat_app_secret="",
        chat_template_id="",
        cors_origins="",
        journal_movie_enabled=False,
        post_clips_enabled=False,
        qwen_daily_requests=12,
    )
    if not settings.qwen_api_key.get_secret_value():
        raise SystemExit("本机未配置写作服务，未启动。请由服务维护者在本机进程环境配置，勿在小程序中填写。")
    app = create_app(settings)
    identity = "devtools-" + secrets.token_hex(16)

    @app.middleware("http")
    async def local_only(request: Request, call_next):
        if (
            not request.client
            or request.client.host != "127.0.0.1"
            or request.headers.get("host") != HOST
            or request.headers.get("origin") not in (None, "https://servicewechat.com")
            or (request.method, request.url.path) not in ALLOWED
            or request.url.query
        ):
            return JSONResponse({}, status_code=404)
        return await call_next(request)

    @app.post(SESSION)
    def session(request: Request):
        if request.headers.get("X-Bird-DevTools") != "writing":
            return JSONResponse({}, status_code=403)
        return JSONResponse(
            {"access_token": app.state.auth.issue(identity), "expires_in": TTL},
            headers={"Cache-Control": "no-store"},
        )

    return app


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="bird-writing-") as directory:
        uvicorn.run(
            create_local(directory),
            host="127.0.0.1",
            port=18200,
            proxy_headers=False,
            ws="none",
            access_log=False,
        )
