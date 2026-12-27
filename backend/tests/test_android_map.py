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


def test_public_map_hidpi_satellite_and_place_suggestions(devices, monkeypatch):
    import json

    from bird_business import finder_places

    client, _, _, _ = devices
    state = client.app.state
    settings = state.settings.model_copy(update={"tencent_map_key": SecretStr("sample-key")})
    state.settings = settings
    state.finder_places.settings = settings
    state.place_labels.settings = settings

    class FakeMap:
        def open(self, request, timeout):
            url = urlsplit(request.full_url)
            query = parse_qs(url.query)
            if url.path == "/ws/staticmap/v2/":
                assert query["scale"] == ["2"] and query["maptype"] == ["hybrid"]
                data = BytesIO()
                Image.new("RGB", (600, 400)).save(data, "PNG")
                data.seek(0)
                return data
            if url.path == "/ws/geocoder/v1/":
                return BytesIO(json.dumps({"status": 348, "message": "缺少城市名称"}).encode())
            if url.path == "/ws/place/v1/suggestion/":
                assert query["keyword"] == ["颐和园"]
                return BytesIO(
                    json.dumps(
                        {
                            "status": 0,
                            "data": [
                                {
                                    "title": "颐和园",
                                    "address": "北京市海淀区新建宫门路19号",
                                    "province": "北京市",
                                    "city": "北京市",
                                    "district": "海淀区",
                                    "location": {"lat": 39.99299, "lng": 116.272362},
                                },
                                {
                                    "title": "颐和园-北宫门",
                                    "address": "北京市海淀区青龙桥街道",
                                    "province": "北京市",
                                    "city": "北京市",
                                    "district": "海淀区",
                                    "location": {"lat": 40.001, "lng": 116.277},
                                },
                            ],
                        }
                    ).encode()
                )
            raise AssertionError(url.path)

    fake = FakeMap()
    monkeypatch.setattr(android_map, "build_opener", lambda *_: fake)
    monkeypatch.setattr(finder_places, "build_opener", lambda *_: fake)

    # Guest viewport without auth token works with HiDPI scale=2 and hybrid maptype.
    vp = client.post(
        "/api/v1/map/public/viewport",
        json={
            "latitude": 39.99,
            "longitude": 116.27,
            "zoom": 14,
            "width": 300,
            "height": 200,
            "scale": 2,
            "maptype": "hybrid",
        },
    )
    assert vp.status_code == 200 and vp.json()["scale"] == 2 and vp.json()["maptype"] == "hybrid"
    assert "sample-key" not in vp.text

    # Guest place lookup resolves short landmark name via Tencent suggestion API.
    pl = client.post("/api/v1/map/public/place", json={"name": "颐和园"})
    assert pl.status_code == 200
    body = pl.json()
    assert body["available"] is True and body["title"] == "颐和园" and len(body["items"]) == 2
    assert body["items"][1]["title"] == "颐和园-北宫门"
