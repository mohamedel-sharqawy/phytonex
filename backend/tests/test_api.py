import io
import json
import os
from pathlib import Path
os.environ["USE_MOCK_MODEL"] = "1"
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageFilter

from app import database, main
from tests.helpers import register

rng = np.random.default_rng(0)
CLASSES_BY_CROP = json.loads(
    (
        Path(__file__).parents[1]
        / "weights"
        / "EfficientNetB0"
        / "classes.json"
    ).read_text(encoding="utf-8")
)


def make_png(size=512, low=0, high=255, blur=0) -> bytes:
    arr = rng.integers(low, high, (size, size, 3), dtype=np.uint8)
    img = Image.fromarray(arr)
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def upload(client, data: bytes, name="leaf.png", content_type="image/png", crop_type="corn"):
    return client.post(
        "/predict",
        files={"file": (name, data, content_type)},
        data={"crop_type": crop_type},
    )


@pytest.fixture()
def client(tmp_path, monkeypatch):
    # isolated DB and uploads folder for every test
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "test.db")
    monkeypatch.setattr(main, "UPLOADS_DIR", tmp_path)
    with TestClient(main.app) as c:
        c.headers.update(register(c, "farmer@test.com")[0])
        yield c


# ---------- /health ----------

def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True


# ---------- /predict: valid ----------

def test_predict_valid_image(client):
    r = upload(client, make_png())
    assert r.status_code == 200
    body = r.json()
    for key in [
        "id", "crop", "disease", "class_name", "confidence", "is_uncertain",
        "top3", "severity", "image_url", "heatmap_url", "recommendation",
        "quality_warning", "created_at",
    ]:
        assert key in body
    assert body["class_name"] in CLASSES_BY_CROP["corn"]
    assert 0 <= body["confidence"] <= 1
    assert len(body["top3"]) == 3
    assert body["top3"][0]["class_name"] == body["class_name"]
    assert body["top3"][0]["confidence"] == body["confidence"]
    assert all(item["class_name"] in CLASSES_BY_CROP["corn"] for item in body["top3"])
    assert [item["confidence"] for item in body["top3"]] == sorted(
        (item["confidence"] for item in body["top3"]), reverse=True
    )
    assert body["image_url"].startswith("/uploads/")


def test_predict_is_deterministic_for_same_image(client):
    data = make_png()
    a = upload(client, data).json()
    b = upload(client, data).json()
    assert a["class_name"] == b["class_name"]
    assert a["confidence"] == b["confidence"]


def test_predict_with_plant_id(client):
    r = client.post(
        "/predict",
        files={"file": ("leaf.png", make_png(), "image/png")},
        data={"plant_id": "plant-1", "crop_type": "corn"},
    )
    assert r.status_code == 200


def test_predict_resolves_crop_from_legacy_plant_id(client):
    response = client.post(
        "/predict",
        files={"file": ("leaf.png", make_png(), "image/png")},
        data={"plant_id": "farmer-1|wheat|31.04,31.37|2026-12-09"},
    )
    assert response.status_code == 200
    assert response.json()["class_name"] in CLASSES_BY_CROP["wheat"]


@pytest.mark.parametrize("crop_type", ["corn", "wheat", "potato", "rice"])
def test_predict_uses_selected_crop_classes(client, crop_type):
    response = upload(client, make_png(), crop_type=crop_type)
    assert response.status_code == 200
    assert response.json()["class_name"] in CLASSES_BY_CROP[crop_type]


def test_predict_rejects_unknown_crop(client):
    response = upload(client, make_png(), crop_type="tomato")
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_CROP"


def test_predict_requires_crop_type(client):
    response = client.post(
        "/predict",
        files={"file": ("leaf.png", make_png(), "image/png")},
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "CROP_REQUIRED"


# ---------- /predict: errors ----------

def test_predict_rejects_non_image_type(client):
    r = upload(client, b"hello", name="a.txt", content_type="text/plain")
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "INVALID_IMAGE"


def test_predict_rejects_corrupted_image(client):
    r = upload(client, b"this is not really a png")
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "INVALID_IMAGE"


def test_predict_rejects_large_file(client):
    r = upload(client, b"0" * (5 * 1024 * 1024 + 1))
    assert r.status_code == 413
    assert r.json()["error"]["code"] == "FILE_TOO_LARGE"


def test_predict_rejects_missing_file(client):
    r = client.post("/predict")
    assert r.status_code == 400
    assert r.json()["error"]["code"] == "INVALID_IMAGE"


def test_predict_rejects_small_image(client):
    r = upload(client, make_png(size=100))
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "LOW_QUALITY"


def test_predict_rejects_blurry_image(client):
    r = upload(client, make_png(blur=10))
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "LOW_QUALITY"


def test_predict_dark_image_returns_warning(client):
    r = upload(client, make_png(low=0, high=60))
    assert r.status_code == 200
    assert r.json()["quality_warning"] is not None


def test_predict_normal_image_has_no_warning(client):
    r = upload(client, make_png())
    assert r.status_code == 200
    assert r.json()["quality_warning"] is None


# ---------- /history ----------

def test_history_empty(client):
    r = client.get("/history")
    assert r.status_code == 200
    assert r.json() == {"total": 0, "items": []}


def test_history_after_predictions(client):
    first = upload(client, make_png()).json()
    second = upload(client, make_png(size=600)).json()

    r = client.get("/history")
    body = r.json()
    assert body["total"] == 2
    assert body["items"][0]["id"] == second["id"]   # newest first
    assert body["items"][1]["id"] == first["id"]


def test_history_pagination(client):
    for size in (300, 400, 500):
        upload(client, make_png(size=size))
    r = client.get("/history", params={"limit": 2, "offset": 0})
    body = r.json()
    assert body["total"] == 3
    assert len(body["items"]) == 2


def test_rejected_image_is_not_saved_in_history(client):
    upload(client, make_png(size=100))
    assert client.get("/history").json()["total"] == 0