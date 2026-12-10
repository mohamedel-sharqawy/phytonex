import io
import os
os.environ["USE_MOCK_MODEL"] = "1"

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import database, main
from tests.helpers import register

rng = np.random.default_rng(3)


def png(size=400) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(rng.integers(0, 255, (size, size, 3), dtype=np.uint8)).save(buf, "PNG")
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "t.db")
    monkeypatch.setattr(main, "UPLOADS_DIR", tmp_path)
    with TestClient(main.app) as c:
        c.farmer, _ = register(c, "f@test.com", ["farmer"])
        c.researcher, _ = register(c, "r@test.com", ["researcher"])
        yield c


def contribute(client, data=None, **over):
    form = {"crop_type": "corn", "latitude": "31.04", "longitude": "31.37",
            "timestamp": "2026-01-01T10:00:00Z",
            "consent_anonymous": "true", "consent_no_pii": "true"}
    form.update(over)
    return client.post("/api/v1/research/contribute",
                       files={"file": ("a.png", data or png(), "image/png")}, data=form,
                       headers=client.farmer)


def test_contribute_list_and_download(client, tmp_path):
    r = contribute(client)
    assert r.status_code == 200
    rec = r.json()["record"]
    assert rec["publisher"] == "مُساهم مجهول"
    assert rec["image_url"].startswith("/uploads/research_")

    items = client.get("/api/v1/research/dataset", headers=client.researcher).json()
    assert items["total"] == 1 and items["items"][0]["id"] == rec["id"]

    assert (tmp_path / rec["image_url"].split("?")[0].split("/")[-1]).is_file()
    d = client.get(rec["download_url"])  # signed link, no header needed
    assert d.status_code == 200
    assert d.headers["content-type"] == "image/jpeg"
    assert "attachment" in d.headers["content-disposition"]


def test_crop_filter(client):
    contribute(client)
    contribute(client, crop_type="rice")
    assert client.get("/api/v1/research/dataset", params={"crop_type": "rice"}, headers=client.researcher).json()["total"] == 1
    assert client.get("/api/v1/research/dataset", params={"crop_type": "all"}, headers=client.researcher).json()["total"] == 2


def test_requires_consent(client):
    assert contribute(client, consent_no_pii="false").status_code == 400


def test_rejects_bad_crop_and_small_image(client):
    assert contribute(client, crop_type="banana").status_code == 400
    assert contribute(client, data=png(100)).status_code == 422


def test_download_missing(client):
    from app import auth
    url = auth.sign_path("/api/v1/research/999/download")
    assert client.get(url).status_code == 404
    assert client.get("/api/v1/research/999/download").status_code == 403
