"""Deterministic result cache keyed by text + model + prompt + schema + settings."""

from __future__ import annotations

import hashlib
import json
from typing import Any

from researcher.db import connect, fetchone


def settings_digest(settings: dict[str, Any] | None = None) -> str:
    payload = json.dumps(settings or {}, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:32]


def make_cache_key(
    *,
    text_digest: str,
    model: str,
    prompt_version: str,
    schema_version: str,
    settings: dict[str, Any] | None = None,
) -> str:
    raw = "|".join(
        [
            text_digest,
            model,
            prompt_version,
            schema_version,
            settings_digest(settings),
        ]
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def get_cached(db_path: str, cache_key: str) -> dict[str, Any] | None:
    conn = connect(db_path)
    try:
        row = fetchone(
            conn,
            "SELECT validated_json, is_mock, is_synthetic, model, prompt_version, "
            "schema_version FROM result_cache WHERE cache_key=?",
            (cache_key,),
        )
        if not row:
            return None
        return {
            "analysis": json.loads(row["validated_json"]),
            "is_mock": bool(row["is_mock"]),
            "is_synthetic": bool(row["is_synthetic"]),
            "model": row["model"],
            "prompt_version": row["prompt_version"],
            "schema_version": row["schema_version"],
        }
    finally:
        conn.close()


def put_cached(
    db_path: str,
    *,
    cache_key: str,
    text_digest: str,
    model: str,
    prompt_version: str,
    schema_version: str,
    settings: dict[str, Any] | None,
    analysis: dict[str, Any],
    is_mock: bool,
    is_synthetic: bool,
    created_at: str,
) -> None:
    conn = connect(db_path)
    try:
        conn.execute(
            "INSERT INTO result_cache(cache_key, text_digest, model, prompt_version, "
            "schema_version, settings_digest, validated_json, is_mock, is_synthetic, created_at) "
            "VALUES(?,?,?,?,?,?,?,?,?,?) "
            "ON CONFLICT(cache_key) DO UPDATE SET "
            "validated_json=excluded.validated_json, created_at=excluded.created_at",
            (
                cache_key,
                text_digest,
                model,
                prompt_version,
                schema_version,
                settings_digest(settings),
                json.dumps(analysis, ensure_ascii=False),
                1 if is_mock else 0,
                1 if is_synthetic else 0,
                created_at,
            ),
        )
        conn.commit()
    finally:
        conn.close()


def invalidate_prompt_version(db_path: str, prompt_version: str) -> int:
    """Old prompt versions remain stored but no longer match new cache keys."""
    conn = connect(db_path)
    try:
        row = conn.execute(
            "SELECT COUNT(*) AS n FROM result_cache WHERE prompt_version=?",
            (prompt_version,),
        ).fetchone()
        return int(row["n"] if row else 0)
    finally:
        conn.close()
