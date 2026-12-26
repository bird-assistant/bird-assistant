from io import BytesIO
from urllib.parse import parse_qs, urlsplit

from PIL import Image
from pydantic import SecretStr
from test_android_link import ROOT, pair
from test_android_link import devices as devices

from bird_business import android_map


def test_only_requested_viewport(devices, monkeypatch):
    client, user, _, _ = devices
    access = pair(client, user)
    endpoint = ROOT + "android/map/"
    payload = {"latitude": 39.92, "longitude": 116.35, "zoom": 14, "width": 393, "height": 425}
    state = client.app.state

    def post(view):
        return client.post(endpoint + "viewport", headers=access, json=view)

    assert post(payload).status_code == 503
    assert post({**payload, "key": "other"}).status_code == 422
    assert post({**payload, "width": 4096}).status_code == 422
    state.settings = state.settings.model_copy(
        update={"tencent_map_key": SecretStr("sample-key"), "tencent_map_secret": SecretStr("sample-secret")}
    )

    class Fake:
        bad = False

        def open(self, request, timeout):
            url = urlsplit(request.full_url)
            assert url.netloc == "apis.map.qq.com" and url.path == "/ws/staticmap/v2/"
            query = parse_qs(url.query)
            assert query["size"] == ["393*425"] and query["center"] == ["39.920000,116.350000"]
            assert "sig" in query and timeout == 5
            data = BytesIO()
            Image.new("RGB", (393, 424 if self.bad else 425)).save(data, "PNG")
            data.seek(0)
            return data

    fake = Fake()
    monkeypatch.setattr(android_map, "build_opener", lambda *_: fake)
    r = post(payload)
    assert r.status_code == 200 and r.json()["image"].startswith("data:image/png;base64,")
    assert "sample-key" not in r.text and "no-store" in r.headers["cache-control"]
    fake.bad = True
    assert post(payload).status_code == 502
    assert (
        client.post(endpoint + "place", headers=access, json={"name": "圆明园"}).json()["available"] is False
    )
    assert (
        client.post(
            endpoint + "district",
            headers=access,
            json={"latitude": 39.92, "longitude": 116.35, "system": "WGS84"},
        ).status_code
        == 200
    )
    assert client.post(endpoint + "other", headers=access, json={}).status_code == 404
