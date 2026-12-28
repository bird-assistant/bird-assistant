"""Local integration check. Generate a WAV and temporary sessions, never read user recordings."""
import hashlib
import io
import math
import secrets
import struct
import tempfile
import wave
from pathlib import Path

from fastapi.testclient import TestClient
from bird_audio.app import create_app as audio_app
from bird_audio.config import AudioSettings
from bird_business.app import create_app as business_app
from bird_business.config import BusinessSettings


def tone():
    out = io.BytesIO()
    with wave.open(out, "wb") as wav:
        wav.setparams((1, 2, 48000, 0, "NONE", ""))
        wav.writeframes(b"".join(struct.pack("<h", int(9000 * math.sin(i * 0.07))) for i in range(144000)))
    return out.getvalue()


def run(tmp):
    key = secrets.token_hex(32)
    cfg = dict(environment="test", mobile_signing_key=key, allow_anonymous=False, _env_file=None)
    business = business_app(BusinessSettings(**cfg, database_path=tmp / "sample.sqlite", android_link=True))
    test = audio_app(AudioSettings(**cfg, engine_backend="mock", temp_dir=tmp / "audio"))
    path = "/api/v1/audio/analyses"
    root = "/api/v1/community/"
    with TestClient(business) as client, TestClient(test) as audio:
        def auth(token):
            return {"Authorization": "Bearer " + token}

        user = auth(business.state.auth.issue("local-test"))
        link = client.post(root + "android/link", headers=user)
        session = client.post(root + "android/session", json={"code": link.json()["code"]})
        android = auth(session.json()["token"])
        assert client.get(root + "account", headers=android).status_code == 200
        encounter = client.get(root + "encounters/capabilities", headers=android)
        assert encounter.status_code == 200
        assert encounter.json()["maxPhotos"] == 4 and encounter.json()["maxAudio"] == 1
        assert client.get(root + "encounters/capabilities").status_code == 401
        source = tone()
        files = {"audio": ("tone.wav", source, "audio/wav")}
        assert audio.get(path, headers=android).status_code == 401
        assert audio.post(path, headers=android, files=files).status_code == 401
        caps = audio.get(path, headers=user).json()
        assert caps["ready"] and caps["binding"] == "sha256-client-reference"
        proof = dict(client_reference="local-sample", source_sha256=hashlib.sha256(source).hexdigest(),
                     principal_sha256=caps["principal_sha256"])
        report = audio.post(path, headers=user, files=files, data=proof)
        assert report.status_code == 200, report.status_code
        assert report.json()["evidence"] == {"version": 1, **proof}
        for changed in ("source_sha256", "principal_sha256"):
            altered = {**proof, changed: "0" * 64}
            assert audio.post(path, headers=user, files=files, data=altered).status_code == 409
        print("3 s WAV, real FFmpeg, mock engine. Android account 200, encounter 200, guest encounter 401, audio GET/POST 401.")
        print("Test mobile session audio 200, owner and file mismatch 409.")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        run(Path(folder))
