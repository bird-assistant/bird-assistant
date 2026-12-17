"""GET-only release gate. Check real routes, not login, provider output or user data."""

import argparse
import http.client
import json
import ssl

HOST = "api.auroraliu.cn"
READS = (
    "journal/capabilities",
    "map/trip-capabilities",
    "map/find-birds-capabilities",
    "community/clips/capabilities",
    "community/media-studio/capabilities",
    "community/books/capabilities",
    "community/journal-sync/capabilities",
    "journal/movies/capabilities",
)
WRITES = (
    "journal/suggestions",
    "journal/transcriptions",
    "journal/note-answers",
    "journal/edit-suggestions",
    "map/trip-plan",
    "map/find-birds-context",
    "map/find-birds",
    "community/clips/video",
    "community/clips/audio",
)


class LocalTLS(http.client.HTTPSConnection):
    """Connect to the new proxy on this server with normal hostname and certificate validation."""

    def connect(self):
        self.sock = self._context.wrap_socket(
            self._create_connection(("127.0.0.1", self.port), self.timeout), server_hostname=self.host
        )


def fetch(mode, route):
    connection = (
        http.client.HTTPConnection("127.0.0.1", 8200, timeout=8)
        if mode == "local"
        else LocalTLS(HOST, 8080, context=ssl.create_default_context(), timeout=8)
    )
    try:
        connection.request("GET", "/api/v1/" + route)
        response = connection.getresponse()
        return response.status, response.headers, response.read(16384)
    finally:
        connection.close()


def check(mode, get=fetch):
    missing = []
    for route in READS + WRITES:
        status, headers, _ = get(mode, route)
        if route in READS:
            valid = status == 401 and "application/json" in headers.get("Content-Type", "")
        else:
            valid = status == 405 and "POST" in headers.get("Allow", "").split(", ")
        if not valid:
            missing.append(f"{route} HTTP {status}")
    if missing:
        raise SystemExit(f"{mode} 路由检查失败 " + ", ".join(missing))
    print(f"{mode} 已核对 {len(READS + WRITES)} 条移动端路由，未调用模型。")
    if mode == "proxy":
        try:
            status, _, body = get(mode, "audio/readyz")
            data = json.loads(body)
            if (
                status == 200
                and data.get("status") == "ready"
                and data.get("models")
                and all(item.get("ready") is True for item in data["models"])
            ):
                print("声音模型就绪。")
                return
        except (OSError, http.client.HTTPException, ValueError, TypeError, AttributeError):
            pass
        print("警告：声音识别尚未就绪，检查 8220 及代理。业务服务可单独上线。")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("local", "proxy"))
    check(parser.parse_args().mode)
