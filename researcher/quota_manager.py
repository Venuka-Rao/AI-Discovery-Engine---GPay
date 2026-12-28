"""Configurable free-tier quota tracking. Never auto-purchases credits."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from researcher.db import connect, fetchone


def _utc_day() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


DEFAULTS = {
    "requests_per_minute": 30,
    "requests_per_day": 80,
    "tokens_per_minute": 60000,
    "tokens_per_day": 200000,
    "max_records_per_run": 100,
    "max_retries": 3,
    "reserved_eval": 20,
    "reserved_demo": 10,
    "free_quota_verified": 0,
}


@dataclass
class QuotaSnapshot:
    day: str
    requests_today: int
    mock_requests_today: int
    input_tokens_today: int
    output_tokens_today: int
    requests_per_day: int
    reserved_eval: int
    reserved_demo: int
    usable_daily_requests: int
    remaining_requests: int
    free_quota_verified: bool
    live_allowed: bool
    block_reason: str | None


def ensure_quota_config(db_path: str) -> None:
    conn = connect(db_path)
    try:
        row = fetchone(conn, "SELECT config_id FROM quota_config WHERE config_id=1")
        if not row:
            conn.execute(
                "INSERT INTO quota_config(config_id, requests_per_minute, requests_per_day, "
                "tokens_per_minute, tokens_per_day, max_records_per_run, max_retries, "
                "reserved_eval, reserved_demo, free_quota_verified, updated_at) "
                "VALUES(1,?,?,?,?,?,?,?,?,?,?)",
                (
                    DEFAULTS["requests_per_minute"],
                    DEFAULTS["requests_per_day"],
                    DEFAULTS["tokens_per_minute"],
                    DEFAULTS["tokens_per_day"],
                    DEFAULTS["max_records_per_run"],
                    DEFAULTS["max_retries"],
                    DEFAULTS["reserved_eval"],
                    DEFAULTS["reserved_demo"],
                    DEFAULTS["free_quota_verified"],
                    _utc_now(),
                ),
            )
            conn.commit()
    finally:
        conn.close()


def get_config(db_path: str) -> dict:
    ensure_quota_config(db_path)
    conn = connect(db_path)
    try:
        row = fetchone(conn, "SELECT * FROM quota_config WHERE config_id=1")
        return dict(row) if row else dict(DEFAULTS)
    finally:
        conn.close()


def set_free_quota_verified(db_path: str, verified: bool) -> None:
    ensure_quota_config(db_path)
    conn = connect(db_path)
    try:
        conn.execute(
            "UPDATE quota_config SET free_quota_verified=?, updated_at=? WHERE config_id=1",
            (1 if verified else 0, _utc_now()),
        )
        conn.commit()
    finally:
        conn.close()


def snapshot(db_path: str) -> QuotaSnapshot:
    cfg = get_config(db_path)
    day = _utc_day()
    conn = connect(db_path)
    try:
        row = fetchone(conn, "SELECT * FROM quota_ledger WHERE day=?", (day,))
        requests = int(row["requests"] if row else 0)
        mock_requests = int(row["mock_requests"] if row else 0)
        tin = int(row["input_tokens"] if row else 0)
        tout = int(row["output_tokens"] if row else 0)
    finally:
        conn.close()
    rpd = int(cfg["requests_per_day"])
    reserved = int(cfg["reserved_eval"]) + int(cfg["reserved_demo"])
    usable = max(0, rpd - reserved)
    remaining = max(0, usable - requests)
    verified = bool(cfg["free_quota_verified"])
    live_allowed = verified and remaining > 0
    block = None
    if not verified:
        block = "free_quota_unverified"
    elif remaining <= 0:
        block = "daily_quota_exhausted"
    return QuotaSnapshot(
        day=day,
        requests_today=requests,
        mock_requests_today=mock_requests,
        input_tokens_today=tin,
        output_tokens_today=tout,
        requests_per_day=rpd,
        reserved_eval=int(cfg["reserved_eval"]),
        reserved_demo=int(cfg["reserved_demo"]),
        usable_daily_requests=usable,
        remaining_requests=remaining,
        free_quota_verified=verified,
        live_allowed=live_allowed,
        block_reason=block,
    )


def record_usage(
    db_path: str,
    *,
    requests: int = 0,
    input_tokens: int = 0,
    output_tokens: int = 0,
    mock: bool = True,
) -> None:
    day = _utc_day()
    conn = connect(db_path)
    try:
        conn.execute(
            "INSERT INTO quota_ledger(day, requests, input_tokens, output_tokens, mock_requests) "
            "VALUES(?,?,?,?,?) "
            "ON CONFLICT(day) DO UPDATE SET "
            "requests=requests+excluded.requests, "
            "input_tokens=input_tokens+excluded.input_tokens, "
            "output_tokens=output_tokens+excluded.output_tokens, "
            "mock_requests=mock_requests+excluded.mock_requests",
            (
                day,
                0 if mock else requests,
                0 if mock else input_tokens,
                0 if mock else output_tokens,
                requests if mock else 0,
            ),
        )
        conn.commit()
    finally:
        conn.close()


def estimate_days(uncached_requests: int, usable_daily: int) -> int | None:
    if usable_daily <= 0:
        return None
    return (uncached_requests + usable_daily - 1) // usable_daily


def backoff_seconds(attempt: int, retry_after: float | None = None) -> float:
    if retry_after is not None and retry_after > 0:
        return float(retry_after)
    # Exponential backoff with cap; jitter left to caller if needed.
    return min(300.0, (2 ** max(0, attempt)) * 1.0)
