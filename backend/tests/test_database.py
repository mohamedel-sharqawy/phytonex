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
