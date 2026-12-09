import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "phytonex.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS diagnoses (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    plant_id        TEXT,
    class_name      TEXT NOT NULL,
    crop            TEXT NOT NULL,
    disease         TEXT NOT NULL,
    confidence      REAL NOT NULL,
    is_uncertain    INTEGER NOT NULL,
    severity        TEXT,
    image_url       TEXT NOT NULL,
    heatmap_url     TEXT,
    quality_warning TEXT,
    created_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_diagnoses_created ON diagnoses(created_at DESC);

CREATE TABLE IF NOT EXISTS research_dataset (
    id                 TEXT PRIMARY KEY,
    publisher          TEXT NOT NULL DEFAULT 'مُساهم مجهول',
    crop_type          TEXT NOT NULL,
    crop_name_ar       TEXT NOT NULL,
    predicted_class_ar TEXT NOT NULL,
    image_hash         TEXT NOT NULL,
    latitude           REAL NOT NULL,
    longitude          REAL NOT NULL,
    region_ar          TEXT NOT NULL,
    timestamp          TEXT NOT NULL,
    dimensions         TEXT NOT NULL,
    quality_verified   INTEGER NOT NULL DEFAULT 1,
    consent_anonymous  INTEGER NOT NULL DEFAULT 1,
    consent_no_pii     INTEGER NOT NULL DEFAULT 1,
    image_url          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reminders (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL DEFAULT 'farmer_1',
    title       TEXT NOT NULL,
    category    TEXT NOT NULL,
    category_ar TEXT NOT NULL,
    crop_type   TEXT NOT NULL,
    due_at      TEXT NOT NULL,
    priority    TEXT NOT NULL,
    completed   INTEGER NOT NULL DEFAULT 0,
    notes       TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS messages (
    id              TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    sender_id       TEXT NOT NULL,
    sender_role     TEXT NOT NULL,
    sender_name     TEXT NOT NULL,
    recipient_id    TEXT NOT NULL,
    text            TEXT NOT NULL,
    scan_attachment TEXT,
    timestamp       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, timestamp ASC);
"""


@contextmanager
def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(SCHEMA)


def insert_diagnosis(
    *,
    class_name: str,
    crop: str,
    disease: str,
    confidence: float,
    is_uncertain: bool,
    image_url: str,
    severity: Optional[str] = None,
    heatmap_url: Optional[str] = None,
    quality_warning: Optional[str] = None,
    plant_id: Optional[str] = None,
) -> dict:
    created_at = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO diagnoses
              (plant_id, class_name, crop, disease, confidence, is_uncertain,
               severity, image_url, heatmap_url, quality_warning, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                plant_id, class_name, crop, disease, confidence,
                int(is_uncertain), severity, image_url, heatmap_url,
                quality_warning, created_at,
            ),
        )
        row = conn.execute(
            "SELECT * FROM diagnoses WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
    return dict(row)


def list_diagnoses(limit: int = 20, offset: int = 0, user_id: Optional[str] = None) -> list[dict]:
    with get_conn() as conn:
        if user_id:
            rows = conn.execute(
                "SELECT * FROM diagnoses WHERE plant_id LIKE ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                (f"{user_id}|%", limit, offset),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM diagnoses ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
                (limit, offset),
            ).fetchall()
    return [dict(r) for r in rows]


def count_diagnoses(user_id: Optional[str] = None) -> int:
    with get_conn() as conn:
        if user_id:
            return conn.execute(
                "SELECT COUNT(*) FROM diagnoses WHERE plant_id LIKE ?", (f"{user_id}|%",)
            ).fetchone()[0]
        return conn.execute("SELECT COUNT(*) FROM diagnoses").fetchone()[0]


# ---------- research dataset ----------

def insert_research_record(record: dict) -> dict:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO research_dataset
              (id, publisher, crop_type, crop_name_ar, predicted_class_ar, image_hash,
               latitude, longitude, region_ar, timestamp, dimensions, quality_verified,
               consent_anonymous, consent_no_pii, image_url)
            VALUES (?, 'مُساهم مجهول', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?)
            """,
            (
                record["id"], record["crop_type"], record["crop_name_ar"],
                record["predicted_class_ar"], record["image_hash"],
                record["latitude"], record["longitude"], record["region_ar"],
                record["timestamp"], record["dimensions"], record["image_url"],
            ),
        )
    return {**record, "publisher": "مُساهم مجهول"}


def list_research_records(crop_type: Optional[str] = None, search: Optional[str] = None) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM research_dataset ORDER BY timestamp DESC"
        ).fetchall()
    items = []
    for r in rows:
        d = dict(r)
        d["publisher"] = "مُساهم مجهول"
        d["quality_verified"] = bool(d["quality_verified"])
        d["consent_anonymous"] = bool(d["consent_anonymous"])
        d["consent_no_pii"] = bool(d["consent_no_pii"])
        if crop_type and crop_type != "all" and d["crop_type"] != crop_type:
            continue
        if search:
            q = search.strip().lower()
            hay = f"{d['crop_name_ar']} {d['region_ar']} {d['image_hash']} {d['predicted_class_ar']}".lower()
            if q not in hay:
                continue
        items.append(d)
    return items


# ---------- reminders ----------

def list_reminders(user_id: Optional[str] = None) -> list[dict]:
    with get_conn() as conn:
        if user_id:
            rows = conn.execute(
                "SELECT * FROM reminders WHERE user_id = ? ORDER BY due_at ASC", (user_id,)
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM reminders ORDER BY due_at ASC").fetchall()
    return [{**dict(r), "completed": bool(r["completed"])} for r in rows]


def insert_reminder(rem: dict) -> dict:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO reminders (id, user_id, title, category, category_ar, crop_type, due_at, priority, completed, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rem["id"], rem.get("user_id", "farmer_1"), rem["title"], rem["category"],
                rem["category_ar"], rem["crop_type"], rem["due_at"], rem["priority"],
                int(rem.get("completed", False)), rem.get("notes", ""),
            ),
        )
    return {**rem, "completed": bool(rem.get("completed", False))}


def update_reminder(rem_id: str, patch: dict) -> Optional[dict]:
    allowed = {k: v for k, v in patch.items() if k in {"completed", "title", "priority", "due_at", "notes"}}
    if not allowed:
        return None
    if "completed" in allowed:
        allowed["completed"] = int(bool(allowed["completed"]))
    sets = ", ".join(f"{k} = ?" for k in allowed)
    vals = list(allowed.values()) + [rem_id]
    with get_conn() as conn:
        conn.execute(f"UPDATE reminders SET {sets} WHERE id = ?", vals)
        row = conn.execute("SELECT * FROM reminders WHERE id = ?", (rem_id,)).fetchone()
    return {**dict(row), "completed": bool(row["completed"])} if row else None


def delete_reminder(rem_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM reminders WHERE id = ?", (rem_id,))
    return cur.rowcount > 0


# ---------- messages ----------

def list_messages(conversation_id: str) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC",
            (conversation_id,),
        ).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        out.append({
            "id": d["id"],
            "senderId": d["sender_id"],
            "senderRole": d["sender_role"],
            "senderName": d["sender_name"],
            "recipientId": d["recipient_id"],
            "text": d["text"],
            "timestamp": d["timestamp"],
            "scanAttachment": json.loads(d["scan_attachment"]) if d["scan_attachment"] else None,
        })
    return out


def insert_message(msg: dict) -> dict:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO messages (id, conversation_id, sender_id, sender_role, sender_name, recipient_id, text, scan_attachment, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                msg["id"], msg["conversation_id"], msg["sender_id"], msg["sender_role"],
                msg["sender_name"], msg["recipient_id"], msg["text"],
                json.dumps(msg["scan_attachment"], ensure_ascii=False) if msg.get("scan_attachment") else None,
                msg["timestamp"],
            ),
        )
    return {
        "id": msg["id"],
        "senderId": msg["sender_id"],
        "senderRole": msg["sender_role"],
        "senderName": msg["sender_name"],
        "recipientId": msg["recipient_id"],
        "text": msg["text"],
        "timestamp": msg["timestamp"],
        "scanAttachment": msg.get("scan_attachment"),
    }
