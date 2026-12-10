import sqlite3

from app import database


def test_init_db_migrates_legacy_messages(tmp_path, monkeypatch):
    db_path = tmp_path / "legacy.db"
    monkeypatch.setattr(database, "DB_PATH", db_path)
    with sqlite3.connect(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
            INSERT INTO users (id, name) VALUES (1, 'Legacy Farmer');
            CREATE TABLE messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                sender_id TEXT NOT NULL,
                sender_role TEXT NOT NULL,
                sender_name TEXT NOT NULL,
                recipient_id TEXT NOT NULL,
                text TEXT NOT NULL,
                scan_attachment TEXT,
                timestamp TEXT NOT NULL
            );
            INSERT INTO messages VALUES (
                'legacy-1', 'conv_1_2', '1', 'farmer', 'Legacy Farmer',
                '2', 'Existing message', NULL, '2026-12-10T12:00:00+00:00'
            );
            """
        )

    database.init_db()

    messages = database.list_messages("conv_1_2")
    assert len(messages) == 1
    assert messages[0]["text"] == "Existing message"
    assert messages[0]["sender_role"] == "farmer"
    assert messages[0]["sender_name"] == "Legacy Farmer"
    assert messages[0]["created_at"] == "2026-12-10T12:00:00+00:00"

    created = database.insert_message(
        conversation_id="conv_1_2",
        sender_id=1,
        sender_role="farmer",
        recipient_id=2,
        text="New message",
        diagnosis_id=None,
        scan=None,
    )
    assert created["text"] == "New message"

    database.init_db()
    assert len(database.list_messages("conv_1_2")) == 2


def test_get_conn_creates_database_parent_directory(tmp_path, monkeypatch):
    db_path = tmp_path / "data" / "phytonex.db"
    monkeypatch.setattr(database, "DB_PATH", db_path)

    with database.get_conn() as conn:
        conn.execute("SELECT 1")

    assert db_path.is_file()


def test_init_db_migrates_legacy_reminders(tmp_path, monkeypatch):
    db_path = tmp_path / "legacy.db"
    monkeypatch.setattr(database, "DB_PATH", db_path)
    with sqlite3.connect(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
            INSERT INTO users (id, name) VALUES (1, 'Legacy Farmer');
            CREATE TABLE reminders (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                category_ar TEXT NOT NULL,
                crop_type TEXT NOT NULL,
                due_at TEXT NOT NULL,
                priority TEXT NOT NULL,
                completed INTEGER NOT NULL DEFAULT 0,
                notes TEXT NOT NULL DEFAULT ''
            );
            INSERT INTO reminders VALUES (
                '7', '1', 'Water', 'irrigation', 'Irrigation',
                'corn', '2026-12-11T08:00', 'normal', 0, ''
            );
            INSERT INTO reminders VALUES (
                'legacy-id', 'farmer_1', 'Legacy task', 'scan', 'Scan',
                'corn', '2026-12-12T08:00', 'normal', 0, ''
            );
            """
        )

    database.init_db()

    with database.get_conn() as conn:
        migrated = conn.execute("SELECT * FROM reminders WHERE id = 7").fetchone()
    assert migrated["title"] == "Water"
    assert migrated["user_id"] == 1
    assert migrated["created_at"]
    with database.get_conn() as conn:
        legacy = conn.execute(
            "SELECT title FROM reminders_legacy WHERE id = 'legacy-id'"
        ).fetchone()
    assert legacy["title"] == "Legacy task"

    created = database.insert_reminder(
        1,
        title="Check leaves",
        category="scan",
        crop_type="corn",
        due_at="2026-12-12T08:00",
        priority="normal",
        notes="",
    )
    assert created["id"] > 0
