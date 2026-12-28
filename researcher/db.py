"""SQLite helpers for private/runs.sqlite. Baseline research.sqlite stays read-only."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

from researcher import __version__

MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"


def connect(db_path: str | Path, *, readonly: bool = False) -> sqlite3.Connection:
    path = Path(db_path)
    if readonly:
        if not path.exists():
            raise FileNotFoundError(f"Database not found: {path}")
        uri = path.resolve().as_uri() + "?mode=ro"
        conn = sqlite3.connect(uri, uri=True)
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db(db_path: str | Path) -> Path:
    path = Path(db_path)
    if path.exists() and path.stat().st_size > 0:
        # Still apply migrations for forward compatibility.
        conn = connect(path)
        try:
            _apply_migrations(conn)
            conn.execute(
                "INSERT INTO meta(key, value) VALUES(?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                ("schema_ready", "1"),
            )
            conn.commit()
        finally:
            conn.close()
        return path

    conn = connect(path)
    try:
        _apply_migrations(conn)
        conn.execute(
            "INSERT OR REPLACE INTO meta(key, value) VALUES(?, ?)",
            ("researcher_version", __version__),
        )
        conn.execute(
            "INSERT OR REPLACE INTO meta(key, value) VALUES(?, ?)",
            ("schema_ready", "1"),
        )
        conn.commit()
    finally:
        conn.close()
    return path


def _apply_migrations(conn: sqlite3.Connection) -> None:
    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_migrations ("
        "filename TEXT PRIMARY KEY, applied_at TEXT NOT NULL)"
    )
    applied = {
        row["filename"]
        for row in conn.execute("SELECT filename FROM schema_migrations")
    }
    for sql_file in sorted(MIGRATIONS_DIR.glob("*.sql")):
        if sql_file.name in applied:
            continue
        script = sql_file.read_text(encoding="utf-8")
        conn.executescript(script)
        conn.execute(
            "INSERT INTO schema_migrations(filename, applied_at) VALUES(?, datetime('now'))",
            (sql_file.name,),
        )


def fetchone(conn: sqlite3.Connection, sql: str, params: tuple[Any, ...] = ()) -> sqlite3.Row | None:
    return conn.execute(sql, params).fetchone()


def fetchall(conn: sqlite3.Connection, sql: str, params: tuple[Any, ...] = ()) -> list[sqlite3.Row]:
    return list(conn.execute(sql, params))


def count(conn: sqlite3.Connection, sql: str, params: tuple[Any, ...] = ()) -> int:
    row = conn.execute(sql, params).fetchone()
    return int(row[0]) if row else 0
