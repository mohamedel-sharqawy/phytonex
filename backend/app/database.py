import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "phytonex.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS diagnoses (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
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
CREATE INDEX IF NOT EXISTS idx_diagnoses_created ON diagnoses(created_at DESC);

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


def list_diagnoses(limit: int = 20, offset: int = 0) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM diagnoses ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
            (limit, offset),
        ).fetchall()
    return [dict(r) for r in rows]


def count_diagnoses() -> int:
    with get_conn() as conn:
        return conn.execute("SELECT COUNT(*) FROM diagnoses").fetchone()[0]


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
    created_at = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO research_samples
              (crop_type, latitude, longitude, captured_at, image_url,
               image_hash, dimensions, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (crop_type, latitude, longitude, captured_at, image_url,
             image_hash, dimensions, created_at),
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
