"""Transactional job queue with leases, pause/resume and idempotent completion."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from researcher.db import connect, count, fetchall, fetchone

JOB_STATES = (
    "pending",
    "running",
    "completed",
    "cached",
    "skipped",
    "failed",
    "deferred",
    "review",
    "privacy_hold",
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(microsecond=0)


def _iso(dt: datetime) -> str:
    return dt.isoformat()


def create_run(
    db_path: str,
    *,
    mode: str,
    prompt_version: str,
    schema_version: str,
    model: str,
    settings_digest: str,
    fixture_label: str | None,
    limit_n: int | None,
    batch_size: int,
    max_retries: int,
) -> str:
    run_id = str(uuid.uuid4())
    now = _iso(_utc_now())
    conn = connect(db_path)
    try:
        conn.execute(
            "INSERT INTO analysis_runs(run_id, mode, status, prompt_version, schema_version, model, "
            "settings_digest, fixture_label, limit_n, batch_size, max_retries, created_at, updated_at) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                run_id,
                mode,
                "pending",
                prompt_version,
                schema_version,
                model,
                settings_digest,
                fixture_label,
                limit_n,
                batch_size,
                max_retries,
                now,
                now,
            ),
        )
        conn.execute(
            "INSERT INTO run_events(run_id, event_type, detail, created_at) VALUES(?,?,?,?)",
            (run_id, "created", f"mode={mode}", now),
        )
        conn.commit()
        return run_id
    finally:
        conn.close()


def enqueue_jobs(
    db_path: str,
    run_id: str,
    items: list[dict],
    *,
    max_attempts: int = 3,
) -> int:
    now = _iso(_utc_now())
    conn = connect(db_path)
    try:
        n = 0
        for item in items:
            conn.execute(
                "INSERT OR IGNORE INTO jobs(run_id, record_id, revision, state, attempts, max_attempts, "
                "cache_key, created_at, updated_at) VALUES(?,?,?,?,0,?,?,?,?)",
                (
                    run_id,
                    item["record_id"],
                    item["revision"],
                    "pending",
                    max_attempts,
                    item.get("cache_key"),
                    now,
                    now,
                ),
            )
            n += 1
        conn.execute(
            "UPDATE analysis_runs SET status='running', updated_at=? WHERE run_id=?",
            (now, run_id),
        )
        conn.execute(
            "INSERT INTO run_events(run_id, event_type, detail, created_at) VALUES(?,?,?,?)",
            (run_id, "enqueued", f"jobs={n}", now),
        )
        conn.commit()
        return n
    finally:
        conn.close()


def claim_next_job(db_path: str, run_id: str, *, lease_seconds: int = 60) -> dict | None:
    now = _utc_now()
    lease = _iso(now + timedelta(seconds=lease_seconds))
    now_s = _iso(now)
    conn = connect(db_path)
    try:
        run = fetchone(conn, "SELECT status FROM analysis_runs WHERE run_id=?", (run_id,))
        if not run or run["status"] in {"paused", "cancelled", "completed", "failed"}:
            return None
        # Recover expired leases
        conn.execute(
            "UPDATE jobs SET state='pending', lease_until=NULL, updated_at=? "
            "WHERE run_id=? AND state='running' AND lease_until IS NOT NULL AND lease_until <= ?",
            (now_s, run_id, now_s),
        )
        job = fetchone(
            conn,
            "SELECT * FROM jobs WHERE run_id=? AND state='pending' "
            "ORDER BY job_id ASC LIMIT 1",
            (run_id,),
        )
        if not job:
            return None
        cur = conn.execute(
            "UPDATE jobs SET state='running', attempts=attempts+1, lease_until=?, updated_at=? "
            "WHERE job_id=? AND state='pending'",
            (lease, now_s, job["job_id"]),
        )
        if cur.rowcount != 1:
            conn.rollback()
            return None
        conn.commit()
        return dict(fetchone(conn, "SELECT * FROM jobs WHERE job_id=?", (job["job_id"],)))
    finally:
        conn.close()


def complete_job(
    db_path: str,
    job_id: int,
    *,
    state: str,
    cache_key: str | None = None,
    error_code: str | None = None,
    error_detail: str | None = None,
    input_tokens: int | None = None,
    output_tokens: int | None = None,
    result_kind: str | None = None,
) -> None:
    now = _iso(_utc_now())
    conn = connect(db_path)
    try:
        conn.execute(
            "UPDATE jobs SET state=?, cache_key=COALESCE(?, cache_key), error_code=?, error_detail=?, "
            "input_tokens=?, output_tokens=?, result_kind=?, lease_until=NULL, updated_at=? "
            "WHERE job_id=?",
            (
                state,
                cache_key,
                error_code,
                error_detail,
                input_tokens,
                output_tokens,
                result_kind,
                now,
                job_id,
            ),
        )
        conn.commit()
    finally:
        conn.close()


def set_run_status(db_path: str, run_id: str, status: str, detail: str = "") -> None:
    now = _iso(_utc_now())
    conn = connect(db_path)
    try:
        extras = ""
        params: list = [status, now, run_id]
        if status == "paused":
            conn.execute(
                "UPDATE analysis_runs SET status=?, updated_at=?, paused_at=? WHERE run_id=?",
                (status, now, now, run_id),
            )
        elif status == "cancelled":
            conn.execute(
                "UPDATE analysis_runs SET status=?, updated_at=?, cancelled_at=? WHERE run_id=?",
                (status, now, now, run_id),
            )
            conn.execute(
                "UPDATE jobs SET state='skipped', updated_at=? WHERE run_id=? AND state IN ('pending','deferred')",
                (now, run_id),
            )
        else:
            conn.execute(
                "UPDATE analysis_runs SET status=?, updated_at=? WHERE run_id=?",
                (status, now, run_id),
            )
        conn.execute(
            "INSERT INTO run_events(run_id, event_type, detail, created_at) VALUES(?,?,?,?)",
            (run_id, status, detail or status, now),
        )
        conn.commit()
    finally:
        conn.close()


def maybe_complete_run(db_path: str, run_id: str) -> bool:
    conn = connect(db_path)
    try:
        pending = count(
            conn,
            "SELECT COUNT(*) FROM jobs WHERE run_id=? AND state IN ('pending','running','deferred')",
            (run_id,),
        )
        if pending == 0:
            now = _iso(_utc_now())
            conn.execute(
                "UPDATE analysis_runs SET status='completed', updated_at=? WHERE run_id=? "
                "AND status NOT IN ('cancelled','failed')",
                (now, run_id),
            )
            conn.execute(
                "INSERT INTO run_events(run_id, event_type, detail, created_at) VALUES(?,?,?,?)",
                (run_id, "completed", "all jobs terminal", now),
            )
            conn.commit()
            return True
        return False
    finally:
        conn.close()


def job_counts(db_path: str, run_id: str) -> dict[str, int]:
    conn = connect(db_path)
    try:
        rows = fetchall(
            conn,
            "SELECT state, COUNT(*) AS n FROM jobs WHERE run_id=? GROUP BY state",
            (run_id,),
        )
        out = {s: 0 for s in JOB_STATES}
        total = 0
        for row in rows:
            out[row["state"]] = int(row["n"])
            total += int(row["n"])
        out["total"] = total
        return out
    finally:
        conn.close()


def latest_run_id(db_path: str) -> str | None:
    conn = connect(db_path)
    try:
        row = fetchone(conn, "SELECT run_id FROM analysis_runs ORDER BY created_at DESC LIMIT 1")
        return row["run_id"] if row else None
    finally:
        conn.close()


def get_run(db_path: str, run_id: str) -> dict | None:
    conn = connect(db_path)
    try:
        row = fetchone(conn, "SELECT * FROM analysis_runs WHERE run_id=?", (run_id,))
        return dict(row) if row else None
    finally:
        conn.close()


def requeue_failed(db_path: str, run_id: str) -> int:
    now = _iso(_utc_now())
    conn = connect(db_path)
    try:
        cur = conn.execute(
            "UPDATE jobs SET state='pending', error_code=NULL, error_detail=NULL, lease_until=NULL, "
            "updated_at=? WHERE run_id=? AND state='failed' AND attempts < max_attempts",
            (now, run_id),
        )
        n = cur.rowcount
        if n:
            conn.execute(
                "UPDATE analysis_runs SET status='running', updated_at=? WHERE run_id=?",
                (now, run_id),
            )
            conn.execute(
                "INSERT INTO run_events(run_id, event_type, detail, created_at) VALUES(?,?,?,?)",
                (run_id, "retry_failed", f"requeued={n}", now),
            )
        conn.commit()
        return n
    finally:
        conn.close()
