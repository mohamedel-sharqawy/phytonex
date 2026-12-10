import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = Path(os.environ.get("PHYTONEX_DB_PATH", BASE_DIR / "phytonex.db"))

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    name           TEXT NOT NULL,
    email          TEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,
    active_role    TEXT NOT NULL,
    region         TEXT,
    title          TEXT,
    specialty      TEXT,
    last_seen      TEXT,
    created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id  INTEGER NOT NULL REFERENCES users(id),
    role     TEXT NOT NULL,
    PRIMARY KEY (user_id, role)
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS diagnoses (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id        INTEGER REFERENCES users(id),
    plant_id       TEXT,
    class_name     TEXT NOT NULL,
    crop           TEXT NOT NULL,
    disease        TEXT NOT NULL,
    confidence     REAL NOT NULL,
    is_uncertain   INTEGER NOT NULL,
    severity       TEXT,
    image_url      TEXT NOT NULL,
    heatmap_url    TEXT,
    quality_warning TEXT,
    created_at     TEXT NOT NULL
);

-- No user_id here on purpose: research samples are anonymous.
CREATE TABLE IF NOT EXISTS research_samples (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    crop_type    TEXT NOT NULL,
    latitude     REAL,
    longitude    REAL,
    captured_at  TEXT,
    image_url    TEXT NOT NULL,
    image_hash   TEXT NOT NULL,
    dimensions   TEXT NOT NULL,
    created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_research_created ON research_samples(created_at DESC);

CREATE TABLE IF NOT EXISTS reminders (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL REFERENCES users(id),
    title       TEXT NOT NULL,
    category    TEXT NOT NULL,
    crop_type   TEXT NOT NULL,
    due_at      TEXT NOT NULL,
    priority    TEXT NOT NULL,
    completed   INTEGER NOT NULL DEFAULT 0,
    notes       TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    approved    INTEGER NOT NULL DEFAULT 1,
    proposed_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders(user_id);

CREATE TABLE IF NOT EXISTS messages (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id  TEXT NOT NULL,
    sender_id        INTEGER NOT NULL REFERENCES users(id),
    sender_role      TEXT NOT NULL,
    recipient_id     INTEGER NOT NULL REFERENCES users(id),
    text             TEXT NOT NULL,
    diagnosis_id     INTEGER REFERENCES diagnoses(id),
    scan_json        TEXT,
    created_at       TEXT NOT NULL,
    audio_path       TEXT
);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, id);
"""


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_conn():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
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
        # databases created before accounts existed have no diagnoses.user_id
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(diagnoses)")}
        if "user_id" not in cols:
            conn.execute("ALTER TABLE diagnoses ADD COLUMN user_id INTEGER REFERENCES users(id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_diagnoses_user ON diagnoses(user_id, created_at DESC)")
        _migrate_reminders(conn)
        _migrate_messages(conn)


def _migrate_reminders(conn: sqlite3.Connection) -> None:
    expected = {
        "id", "user_id", "title", "category", "crop_type", "due_at",
        "priority", "completed", "notes", "created_at", "approved", "proposed_by",
    }
    columns = {
        row["name"]: row["type"]
        for row in conn.execute("PRAGMA table_info(reminders)")
    }
    if set(columns) == expected and columns["id"].upper() == "INTEGER":
        return

    legacy_rows = [
        dict(row)
        for row in conn.execute("SELECT * FROM reminders ORDER BY rowid").fetchall()
    ]
    conn.execute("DROP INDEX IF EXISTS idx_reminders_user")
    conn.execute("ALTER TABLE reminders RENAME TO reminders_legacy")
    conn.execute(
        """CREATE TABLE reminders (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id     INTEGER NOT NULL REFERENCES users(id),
            title       TEXT NOT NULL,
            category    TEXT NOT NULL,
            crop_type   TEXT NOT NULL,
            due_at      TEXT NOT NULL,
            priority    TEXT NOT NULL,
            completed   INTEGER NOT NULL DEFAULT 0,
            notes       TEXT NOT NULL DEFAULT '',
            created_at  TEXT NOT NULL,
            approved    INTEGER NOT NULL DEFAULT 1,
            proposed_by TEXT
        )"""
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_reminders_user ON reminders(user_id)")

    migrated_all = True
    for row in legacy_rows:
        try:
            user_id = int(row["user_id"])
        except (TypeError, ValueError):
            migrated_all = False
            continue
        if conn.execute("SELECT 1 FROM users WHERE id = ?", (user_id,)).fetchone() is None:
            migrated_all = False
            continue

        reminder_id = row.get("id")
        try:
            reminder_id = int(reminder_id)
        except (TypeError, ValueError):
            reminder_id = None

        values = (
            user_id,
            row.get("title") or "",
            row.get("category") or "irrigation",
            row.get("crop_type") or "",
            row.get("due_at") or "",
            row.get("priority") or "normal",
            int(bool(row.get("completed", 0))),
            row.get("notes") or "",
            row.get("created_at") or _now(),
            int(bool(row.get("approved", 1))),
            row.get("proposed_by"),
        )
        if reminder_id is None:
            conn.execute(
                """INSERT INTO reminders
                   (user_id, title, category, crop_type, due_at, priority, completed, notes,
                    created_at, approved, proposed_by)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                values,
            )
        else:
            conn.execute(
                """INSERT INTO reminders
                   (id, user_id, title, category, crop_type, due_at, priority, completed, notes,
                    created_at, approved, proposed_by)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (reminder_id, *values),
            )

    if migrated_all:
        conn.execute("DROP TABLE reminders_legacy")


def _migrate_messages(conn: sqlite3.Connection) -> None:
    expected = {
        "id", "conversation_id", "sender_id", "sender_role", "recipient_id",
        "text", "diagnosis_id", "scan_json", "created_at", "audio_path",
    }
    columns = {row["name"] for row in conn.execute("PRAGMA table_info(messages)")}
    if columns == expected:
        return

    legacy_rows = [
        dict(row)
        for row in conn.execute("SELECT * FROM messages ORDER BY rowid").fetchall()
    ]
    conn.execute("DROP INDEX IF EXISTS idx_messages_conv")
    conn.execute("ALTER TABLE messages RENAME TO messages_legacy")
    conn.execute(
        """CREATE TABLE messages (
            id               INTEGER PRIMARY KEY AUTOINCREMENT,
            conversation_id  TEXT NOT NULL,
            sender_id        INTEGER NOT NULL REFERENCES users(id),
            sender_role      TEXT NOT NULL,
            recipient_id     INTEGER NOT NULL REFERENCES users(id),
            text             TEXT NOT NULL,
            diagnosis_id     INTEGER REFERENCES diagnoses(id),
            scan_json        TEXT,
            created_at       TEXT NOT NULL,
            audio_path       TEXT
        )"""
    )

    for row in legacy_rows:
        created_at = row.get("created_at") or row.get("timestamp") or _now()
        scan_json = row.get("scan_json")
        if scan_json is None:
            scan_json = row.get("scan_attachment")
        message_id = row.get("id")
        try:
            message_id = int(message_id)
        except (TypeError, ValueError):
            message_id = None

        values = (
            row.get("conversation_id"),
            row.get("sender_id"),
            row.get("sender_role") or "unknown",
            row.get("recipient_id"),
            row.get("text") or "",
            row.get("diagnosis_id"),
            scan_json,
            created_at,
            row.get("audio_path"),
        )
        if message_id is None:
            conn.execute(
                """INSERT INTO messages
                   (conversation_id, sender_id, sender_role, recipient_id, text,
                    diagnosis_id, scan_json, created_at, audio_path)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                values,
            )
        else:
            conn.execute(
                """INSERT INTO messages
                   (id, conversation_id, sender_id, sender_role, recipient_id, text,
                    diagnosis_id, scan_json, created_at, audio_path)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (message_id, *values),
            )

    conn.execute("DROP TABLE messages_legacy")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, id)")


# ---------- users, roles, sessions ----------

def _user_with_roles(conn, row) -> Optional[dict]:
    if row is None:
        return None
    user = dict(row)
    user["roles"] = [
        r["role"]
        for r in conn.execute("SELECT role FROM user_roles WHERE user_id = ? ORDER BY role", (user["id"],))
    ]
    return user


def create_user(*, name: str, email: str, password_hash: str, roles: list[str],
                region: Optional[str], title: Optional[str], specialty: Optional[str]) -> dict:
    with get_conn() as conn:
        cur = conn.execute(
            """INSERT INTO users (name, email, password_hash, active_role, region, title, specialty, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (name, email, password_hash, roles[0], region, title, specialty, _now()),
        )
        conn.executemany(
            "INSERT INTO user_roles (user_id, role) VALUES (?, ?)",
            [(cur.lastrowid, r) for r in roles],
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _user_with_roles(conn, row)


def get_user(user_id: int) -> Optional[dict]:
    with get_conn() as conn:
        return _user_with_roles(conn, conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone())


def get_user_by_email(email: str) -> Optional[dict]:
    with get_conn() as conn:
        return _user_with_roles(conn, conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone())


def update_user(user_id: int, **fields) -> dict:
    allowed = {"name", "region", "title", "specialty", "active_role"}
    fields = {k: v for k, v in fields.items() if k in allowed}
    with get_conn() as conn:
        if fields:
            sets = ", ".join(f"{k} = ?" for k in fields)
            conn.execute(f"UPDATE users SET {sets} WHERE id = ?", (*fields.values(), user_id))
        return _user_with_roles(conn, conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone())


def add_user_role(user_id: int, role: str) -> dict:
    with get_conn() as conn:
        conn.execute("INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)", (user_id, role))
        return _user_with_roles(conn, conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone())


def touch_user(user_id: int) -> None:
    """Record activity, at most once a minute, so we can show who is online."""
    now = _now()
    with get_conn() as conn:
        conn.execute(
            "UPDATE users SET last_seen = ? WHERE id = ? AND (last_seen IS NULL OR last_seen < ?)",
            (now, user_id, datetime.now(timezone.utc).replace(second=0, microsecond=0).isoformat()),
        )


def insert_session(token_hash: str, user_id: int, expires_at: str) -> None:
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (token_hash, user_id, expires_at),
        )


def delete_session(token_hash: str) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))


def get_user_by_session(token_hash: str) -> Optional[dict]:
    with get_conn() as conn:
        row = conn.execute(
            """SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id
               WHERE s.token_hash = ?""",
            (token_hash,),
        ).fetchone()
        return _user_with_roles(conn, row)


def list_users_with_role(roles: set[str], exclude_user_id: int) -> list[dict]:
    """One entry per (user, role), so someone with two roles shows up under both."""
    marks = ",".join("?" * len(roles))
    with get_conn() as conn:
        rows = conn.execute(
            f"""SELECT u.id, u.name, u.region, u.title, u.specialty, u.last_seen, r.role
                FROM users u JOIN user_roles r ON r.user_id = u.id
                WHERE r.role IN ({marks}) AND u.id != ?
                ORDER BY u.name""",
            (*sorted(roles), exclude_user_id),
        ).fetchall()
    return [dict(r) for r in rows]


# ---------- diagnoses ----------

def insert_diagnosis(
    *,
    user_id: int,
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
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO diagnoses
              (user_id, plant_id, class_name, crop, disease, confidence, is_uncertain,
               severity, image_url, heatmap_url, quality_warning, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id, plant_id, class_name, crop, disease, confidence,
                int(is_uncertain), severity, image_url, heatmap_url,
                quality_warning, _now(),
            ),
        )
        row = conn.execute("SELECT * FROM diagnoses WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


def list_diagnoses(user_id: int, limit: int = 20, offset: int = 0) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            """SELECT * FROM diagnoses WHERE user_id = ?
               ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?""",
            (user_id, limit, offset),
        ).fetchall()
    return [dict(r) for r in rows]


def count_diagnoses(user_id: int) -> int:
    with get_conn() as conn:
        return conn.execute("SELECT COUNT(*) FROM diagnoses WHERE user_id = ?", (user_id,)).fetchone()[0]


def get_diagnosis(diagnosis_id: int) -> Optional[dict]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM diagnoses WHERE id = ?", (diagnosis_id,)).fetchone()
    return dict(row) if row else None


# ---------- research samples (anonymous) ----------

def insert_research_sample(
    *,
    crop_type: str,
    latitude: Optional[float],
    longitude: Optional[float],
    captured_at: Optional[str],
    image_url: str,
    image_hash: str,
    dimensions: str,
) -> dict:
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO research_samples
              (crop_type, latitude, longitude, captured_at, image_url,
               image_hash, dimensions, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (crop_type, latitude, longitude, captured_at, image_url,
             image_hash, dimensions, _now()),
        )
        row = conn.execute(
            "SELECT * FROM research_samples WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
    return dict(row)


def list_research_samples(
    crop_type: Optional[str] = None, limit: int = 100, offset: int = 0
) -> list[dict]:
    sql = "SELECT * FROM research_samples"
    params: list = []
    if crop_type:
        sql += " WHERE crop_type = ?"
        params.append(crop_type)
    sql += " ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?"
    params += [limit, offset]
    with get_conn() as conn:
        return [dict(r) for r in conn.execute(sql, params).fetchall()]


def count_research_samples(crop_type: Optional[str] = None) -> int:
    sql, params = "SELECT COUNT(*) FROM research_samples", []
    if crop_type:
        sql += " WHERE crop_type = ?"
        params.append(crop_type)
    with get_conn() as conn:
        return conn.execute(sql, params).fetchone()[0]


def get_research_sample(sample_id: int) -> Optional[dict]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM research_samples WHERE id = ?", (sample_id,)
        ).fetchone()
    return dict(row) if row else None


# ---------- reminders ----------

def list_reminders(user_id: int) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM reminders WHERE user_id = ? ORDER BY due_at", (user_id,)
        ).fetchall()
    return [dict(r) for r in rows]


def get_reminder(user_id: int, reminder_id: int) -> Optional[dict]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM reminders WHERE id = ? AND user_id = ?", (reminder_id, user_id)
        ).fetchone()
    return dict(row) if row else None


def insert_reminder(user_id: int, *, title: str, category: str, crop_type: str,
                    due_at: str, priority: str, notes: str, approved: bool = True,
                    proposed_by: Optional[str] = None) -> dict:
    with get_conn() as conn:
        cur = conn.execute(
            """INSERT INTO reminders
                 (user_id, title, category, crop_type, due_at, priority, notes, created_at, approved, proposed_by)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (user_id, title, category, crop_type, due_at, priority, notes, _now(),
             int(approved), proposed_by),
        )
        row = conn.execute("SELECT * FROM reminders WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


def update_reminder(user_id: int, reminder_id: int, **fields) -> Optional[dict]:
    allowed = {"title", "category", "crop_type", "due_at", "priority", "notes", "completed", "approved"}
    fields = {k: (int(v) if k in {"completed", "approved"} else v) for k, v in fields.items() if k in allowed}
    with get_conn() as conn:
        if fields:
            sets = ", ".join(f"{k} = ?" for k in fields)
            conn.execute(
                f"UPDATE reminders SET {sets} WHERE id = ? AND user_id = ?",
                (*fields.values(), reminder_id, user_id),
            )
        row = conn.execute(
            "SELECT * FROM reminders WHERE id = ? AND user_id = ?", (reminder_id, user_id)
        ).fetchone()
    return dict(row) if row else None


def delete_reminder(user_id: int, reminder_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM reminders WHERE id = ? AND user_id = ?", (reminder_id, user_id))
        return cur.rowcount > 0


# ---------- messages ----------

def insert_message(*, conversation_id: str, sender_id: int, sender_role: str, recipient_id: int,
                   text: str, diagnosis_id: Optional[int], scan: Optional[dict],
                   audio_path: Optional[str] = None) -> dict:
    with get_conn() as conn:
        cur = conn.execute(
            """INSERT INTO messages
                 (conversation_id, sender_id, sender_role, recipient_id, text, diagnosis_id,
                  scan_json, created_at, audio_path)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (conversation_id, sender_id, sender_role, recipient_id, text, diagnosis_id,
             json.dumps(scan, ensure_ascii=False) if scan else None, _now(), audio_path),
        )
        row = conn.execute("SELECT * FROM messages WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


def get_message(message_id: int) -> Optional[dict]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM messages WHERE id = ?", (message_id,)).fetchone()
    return dict(row) if row else None


def list_messages(conversation_id: str) -> list[dict]:
    """Messages joined with the sender's name and the attached diagnosis image (if any)."""
    with get_conn() as conn:
        rows = conn.execute(
            """SELECT m.*, u.name AS sender_name, d.image_url AS diagnosis_image
               FROM messages m
               JOIN users u ON u.id = m.sender_id
               LEFT JOIN diagnoses d ON d.id = m.diagnosis_id
               WHERE m.conversation_id = ? ORDER BY m.id""",
            (conversation_id,),
        ).fetchall()
    return [dict(r) for r in rows]


def user_has_seen_diagnosis(user_id: int, diagnosis_id: int) -> bool:
    """True if a diagnosis was attached to a message this user sent or received.
    This is what lets an engineer forward a farmer's case to a researcher."""
    with get_conn() as conn:
        return conn.execute(
            """SELECT 1 FROM messages
               WHERE diagnosis_id = ? AND (sender_id = ? OR recipient_id = ?) LIMIT 1""",
            (diagnosis_id, user_id, user_id),
        ).fetchone() is not None
