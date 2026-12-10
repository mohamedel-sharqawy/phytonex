import io
import os
os.environ["USE_MOCK_MODEL"] = "1"

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import auth, database, main
from tests.helpers import register


def leaf(seed=0) -> bytes:
    r = np.random.default_rng(seed)
    img = np.full((400, 400, 3), (40, 140, 60), np.uint8)
    img = cv2.add(img, r.integers(0, 60, (400, 400, 3), dtype=np.uint8))
    for _ in range(25):
        cv2.circle(img, (int(r.integers(30, 370)), int(r.integers(30, 370))), int(r.integers(5, 20)), (30, 60, 120), -1)
    return cv2.imencode(".jpg", img)[1].tobytes()


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DB_PATH", tmp_path / "t.db")
    monkeypatch.setattr(main, "UPLOADS_DIR", tmp_path)
    with TestClient(main.app) as c:
        yield c


def scan(client, headers, seed=0):
    r = client.post("/predict", files={"file": ("l.jpg", leaf(seed), "image/jpeg")}, headers=headers,
                    data={"plant_id": "corn|31.04,31.37|2026-12-09"})
    assert r.status_code == 200, r.text
    return r.json()


# ---------- auth ----------

def test_register_login_me_logout(client):
    h, user = register(client, "a@x.com", ["farmer"])
    assert user["active_role"] == "farmer" and user["roles"] == ["farmer"]
    assert client.get("/api/v1/me", headers=h).json()["email"] == "a@x.com"
    login = client.post("/api/v1/auth/login", json={"email": "A@x.com", "password": "password123"})
    assert login.status_code == 200
    assert client.post("/api/v1/auth/login", json={"email": "a@x.com", "password": "wrong-pass"}).status_code == 401
    assert client.post("/api/v1/auth/logout", headers=h).status_code == 200
    assert client.get("/api/v1/me", headers=h).status_code == 401


def test_duplicate_email_and_validation(client):
    register(client, "a@x.com")
    r = client.post("/api/v1/auth/register", json={"name": "B B", "email": "a@x.com", "password": "password123", "roles": ["farmer"]})
    assert r.status_code == 409
    r = client.post("/api/v1/auth/register", json={"name": "B B", "email": "b@x.com", "password": "short", "roles": ["farmer"]})
    assert r.status_code == 400 and r.json()["error"]["code"] == "INVALID_REQUEST"
    r = client.post("/api/v1/auth/register", json={"name": "B B", "email": "b@x.com", "password": "password123", "roles": ["admin"]})
    assert r.status_code == 400


@pytest.mark.parametrize("method,url", [("post", "/predict"), ("get", "/history"), ("get", "/api/v1/reminders"),
                                        ("get", "/api/v1/contacts"), ("get", "/api/v1/research/dataset")])
def test_endpoints_need_login(client, method, url):
    assert getattr(client, method)(url).status_code == 401


# ---------- profiles / roles ----------

def test_add_role_and_switch_profile(client):
    h, _ = register(client, "m@x.com", ["farmer"])
    assert client.post("/api/v1/me/active-role", json={"role": "engineer"}, headers=h).status_code == 403
    u = client.post("/api/v1/me/roles", json={"role": "engineer"}, headers=h).json()
    assert u["roles"] == ["engineer", "farmer"] and u["active_role"] == "farmer"
    u = client.post("/api/v1/me/active-role", json={"role": "engineer"}, headers=h).json()
    assert u["active_role"] == "engineer"
    assert client.get("/api/v1/me", headers=h).json()["active_role"] == "engineer"


def test_active_role_gates_endpoints(client):
    h, _ = register(client, "m@x.com", ["farmer", "researcher"])
    assert client.get("/api/v1/research/dataset", headers=h).status_code == 403   # active = farmer
    client.post("/api/v1/me/active-role", json={"role": "researcher"}, headers=h)
    assert client.get("/api/v1/research/dataset", headers=h).status_code == 200


def test_update_profile(client):
    h, _ = register(client, "m@x.com")
    u = client.patch("/api/v1/me", json={"name": "New Name", "region": "Cairo"}, headers=h).json()
    assert u["name"] == "New Name" and u["region"] == "Cairo"


# ---------- history and image ownership ----------

def test_history_is_per_user(client):
    a, _ = register(client, "a@x.com")
    b, _ = register(client, "b@x.com")
    scan(client, a, 1)
    scan(client, a, 2)
    scan(client, b, 3)
    ha, hb = client.get("/history", headers=a).json(), client.get("/history", headers=b).json()
    assert ha["total"] == 2 and len(ha["items"]) == 2
    assert hb["total"] == 1
    assert not {i["id"] for i in ha["items"]} & {i["id"] for i in hb["items"]}


def test_images_only_via_signed_link(client):
    a, _ = register(client, "a@x.com")
    url = scan(client, a)["image_url"]
    assert "sig=" in url
    assert client.get(url).status_code == 200                           # owner's signed link
    assert client.get(url.split("?")[0]).status_code == 403             # bare path: no access
    assert client.get(url.replace("sig=", "sig=0")).status_code == 403  # tampered
    other = url.split("?")[0].replace(".jpg", "x.jpg")
    assert client.get(auth.sign_path(other)).status_code == 404         # valid signature, no such file


def test_expired_link_rejected(client):
    a, _ = register(client, "a@x.com")
    path = scan(client, a)["image_url"].split("?")[0]
    assert client.get(auth.sign_path(path, ttl=-5)).status_code == 403


def test_other_user_cannot_get_image_from_history_or_attach_it(client):
    a, _ = register(client, "a@x.com")
    b, _ = register(client, "b@x.com", ["farmer"])
    eng, eng_user = register(client, "e@x.com", ["engineer"])
    sa = scan(client, a)
    assert sa["image_url"] not in str(client.get("/history", headers=b).json())
    # b is a farmer and may message the engineer, but cannot attach a's scan
    r = client.post("/api/v1/messages", json={"recipient_id": eng_user["id"], "text": "hi", "diagnosis_id": sa["id"]}, headers=b)
    assert r.status_code == 403


# ---------- research ----------

def test_research_images_only_for_researchers(client):
    f, _ = register(client, "f@x.com", ["farmer"])
    r, _ = register(client, "r@x.com", ["researcher"])
    e, _ = register(client, "e@x.com", ["engineer"])
    c = client.post("/api/v1/research/contribute", headers=f, files={"file": ("l.jpg", leaf(), "image/jpeg")},
                    data={"crop_type": "corn", "consent_anonymous": "true", "consent_no_pii": "true"})
    assert c.status_code == 200
    assert client.get("/api/v1/research/dataset", headers=f).status_code == 403
    assert client.get("/api/v1/research/dataset", headers=e).status_code == 403
    item = client.get("/api/v1/research/dataset", headers=r).json()["items"][0]
    assert client.get(item["image_url"]).status_code == 200
    assert client.get(item["download_url"]).status_code == 200
    assert client.get(item["image_url"].split("?")[0]).status_code == 403
    # researchers cannot contribute as farmers
    assert client.post("/api/v1/research/contribute", headers=r, files={"file": ("l.jpg", leaf(), "image/jpeg")},
                       data={"crop_type": "corn", "consent_anonymous": "true", "consent_no_pii": "true"}).status_code == 403


# ---------- reminders ----------

def test_reminders_crud_and_isolation(client):
    a, _ = register(client, "a@x.com")
    b, _ = register(client, "b@x.com")
    r = client.post("/api/v1/reminders", headers=a, json={"title": "Water", "due_at": "2026-12-11T08:00"})
    assert r.status_code == 201
    rid = r.json()["id"]
    assert client.patch(f"/api/v1/reminders/{rid}", headers=a, json={"completed": True}).json()["completed"] is True
    assert client.get("/api/v1/reminders", headers=b).json() == []
    assert client.patch(f"/api/v1/reminders/{rid}", headers=b, json={"completed": False}).status_code == 404
    assert client.delete(f"/api/v1/reminders/{rid}", headers=b).status_code == 404
    assert client.delete(f"/api/v1/reminders/{rid}", headers=a).status_code == 200
    assert client.get("/api/v1/reminders", headers=a).json() == []


def test_engineer_can_propose_reminder_for_farmer_to_approve(client):
    farmer_headers, farmer = register(client, "farmer@reminders.test", ["farmer"])
    engineer_headers, engineer = register(client, "engineer@reminders.test", ["engineer"])

    proposed = client.post(
        "/api/v1/reminders/proposals",
        headers=engineer_headers,
        json={
            "recipient_id": farmer["id"],
            "title": "Check the corn leaves",
            "category": "scan",
            "crop_type": "corn",
            "due_at": "2026-12-11T08:00:00Z",
            "priority": "high",
        },
    )
    assert proposed.status_code == 201, proposed.text
    reminder = proposed.json()
    assert reminder["approved"] is False
    assert reminder["proposed_by"] == engineer["name"]
    assert client.get("/api/v1/reminders", headers=farmer_headers).json()[0]["id"] == reminder["id"]
    assert client.get("/api/v1/reminders", headers=engineer_headers).json() == []

    approved = client.patch(
        f"/api/v1/reminders/{reminder['id']}",
        headers=farmer_headers,
        json={"approved": True},
    )
    assert approved.status_code == 200
    assert approved.json()["approved"] is True
    assert client.patch(
        f"/api/v1/reminders/{reminder['id']}",
        headers=engineer_headers,
        json={"approved": True},
    ).status_code == 403


# ---------- contacts and messages ----------

def test_contact_visibility_by_role(client):
    f, fu = register(client, "f@x.com", ["farmer"])
    e, eu = register(client, "e@x.com", ["engineer"])
    r, ru = register(client, "r@x.com", ["researcher"])
    ids = lambda h: {c["id"] for c in client.get("/api/v1/contacts", headers=h).json()}
    assert ids(f) == {eu["id"]}                     # farmers never see researchers
    assert ids(e) == {fu["id"], ru["id"]}
    assert ids(r) == {fu["id"], eu["id"]}


def test_farmer_cannot_message_researcher(client):
    f, _ = register(client, "f@x.com", ["farmer"])
    _, ru = register(client, "r@x.com", ["researcher"])
    assert client.post("/api/v1/messages", headers=f, json={"recipient_id": ru["id"], "text": "hi"}).status_code == 403


def test_chat_with_scan_attachment_and_forwarding(client):
    f, fu = register(client, "f@x.com", ["farmer"])
    e, eu = register(client, "e@x.com", ["engineer"])
    r, ru = register(client, "r@x.com", ["researcher"])
    s = scan(client, f)
    m = client.post("/api/v1/messages", headers=f, json={"recipient_id": eu["id"], "text": "look", "diagnosis_id": s["id"]})
    assert m.status_code == 201
    conv = client.get("/api/v1/contacts", headers=f).json()[0]["conversation_id"]

    msgs = client.get(f"/api/v1/messages/{conv}", headers=e).json()
    assert msgs[0]["sender_name"] == "Test User" and msgs[0]["scan"]["diagnosis_id"] == s["id"]
    assert msgs[0]["scan"]["latitude"] == 31.04
    assert client.get(msgs[0]["scan"]["image_url"]).status_code == 200

    # the engineer can forward the case to a researcher; the researcher then sees the image
    fw = client.post("/api/v1/messages", headers=e, json={"recipient_id": ru["id"], "text": "fwd", "diagnosis_id": s["id"]})
    assert fw.status_code == 201
    conv2 = client.get("/api/v1/contacts", headers=r).json()
    conv2 = next(c for c in conv2 if c["id"] == eu["id"])["conversation_id"]
    assert client.get(client.get(f"/api/v1/messages/{conv2}", headers=r).json()[0]["scan"]["image_url"]).status_code == 200


def test_outsider_cannot_read_conversation(client):
    f, _ = register(client, "f@x.com", ["farmer"])
    e, eu = register(client, "e@x.com", ["engineer"])
    f2, _ = register(client, "f2@x.com", ["farmer"])
    client.post("/api/v1/messages", headers=f, json={"recipient_id": eu["id"], "text": "private"})
    conv = client.get("/api/v1/contacts", headers=f).json()[0]["conversation_id"]
    assert client.get(f"/api/v1/messages/{conv}", headers=f2).status_code == 403
    assert client.get("/api/v1/messages/conv_1_2", headers=f2).status_code == 403


def test_voice_message_can_be_sent_and_played_in_conversation(client, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "AUDIO_DIR", tmp_path / "audio")
    farmer_headers, _ = register(client, "voice-farmer@x.com", ["farmer"])
    engineer_headers, engineer = register(client, "voice-engineer@x.com", ["engineer"])

    sent = client.post(
        "/api/v1/messages/voice",
        headers=farmer_headers,
        data={"recipient_id": str(engineer["id"])},
        files={"audio": ("voice.webm", b"test audio data", "audio/webm")},
    )
    assert sent.status_code == 201, sent.text
    audio_url = client.get(
        f"/api/v1/messages/conv_{sent.json()['sender_id']}_{engineer['id']}",
        headers=engineer_headers,
    ).json()[0]["audio_url"]
    assert audio_url
    playback = client.get(audio_url)
    assert playback.status_code == 200
    assert playback.content == b"test audio data"
