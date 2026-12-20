import tempfile, sys, json
from pathlib import Path
from fastapi.testclient import TestClient
from bird_business.app import create_app
from bird_business.config import BusinessSettings

with tempfile.TemporaryDirectory() as directory:
    app = create_app(
        BusinessSettings(
            database_path=Path(directory) / "wire.sqlite",
            api_keys="local-archive-review",
            allow_anonymous=False,
            mobile_signing_key="a" * 64,
        )
    )
    with TestClient(app) as client:
        hdr = {"Authorization": "Bearer " + app.state.auth.issue("dummy-birder")}
        result = client.put(
            "/api/v1/community/account", headers=hdr, json={"handle": "bird139", "nickname": "本机联调"}
        )
        assert result.status_code == 200, result.text
        for text in sys.stdin:
            request = json.loads(text)
            r = (
                client.request(
                    request["method"],
                    request["path"],
                    headers={**hdr, **request["headers"]},
                    json=request.get("body"),
                )
                if request.get("body") is not None
                else client.request(request["method"], request["path"], headers={**hdr, **request["headers"]})
            )
            print(
                json.dumps({"statusCode": r.status_code, "data": r.json() if r.content else None}), flush=True
            )
