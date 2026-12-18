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


def valid_route(route, status, headers):
    if route in READS:
        return status == 401 and "application/json" in headers.get("Content-Type", "")
    return status == 405 and "POST" in headers.get("Allow", "").split(", ")


def compare(get=fetch):
    """Read both local paths without login. Print only route names and status, never bodies."""
    print("路径 /api/v1/ | 业务 8200 | 代理 TLS 8080 | 建议")
    failed = False
    for route in READS + WRITES:
        results = []
        for mode in ("local", "proxy"):
            try:
                status, headers, _ = get(mode, route)
                results.append((str(status), valid_route(route, status, headers)))
            except ssl.SSLError:
                results.append(("TLS", False))
            except (OSError, http.client.HTTPException):
                results.append(("连接失败", False))
        (local, business_ok), (proxy, proxy_ok) = results
        if business_ok and proxy_ok:
            advice = "符合预期"
        elif business_ok:
            advice = "检查代理、上游与证书"
        elif proxy_ok:
            advice = "核对代理实际指向的实例"
        else:
            advice = "先核对业务进程与部署版本，再复查代理"
        failed |= not (business_ok and proxy_ok)
        print(f"{route} | {local} | {proxy} | {advice}")
    if failed:
        raise SystemExit(1)


def check(mode, get=fetch):
    missing = []
    for route in READS + WRITES:
        status, headers, _ = get(mode, route)
        if not valid_route(route, status, headers):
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
    parser.add_argument("mode", choices=("local", "proxy", "compare"))
    mode = parser.parse_args().mode
    if mode == "compare":
        compare()
    else:
        check(mode)
