"""Local researcher dashboard / status summaries (aggregates only)."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from researcher.approval_manager import approval_counts
from researcher.db import connect, count, fetchall, fetchone
from researcher.queue import get_run, job_counts, latest_run_id
from researcher.quota_manager import estimate_days, snapshot


def plan_estimate(db_path: str, *, approved_override: int | None = None) -> dict:
    counts = approval_counts(db_path)
    q = snapshot(db_path)
    conn = connect(db_path)
    try:
        cleaned = count(
            conn,
            "SELECT COUNT(*) FROM dispositions WHERE rules_version='historical_v1' "
            "AND decision IN ('outside_screen','candidate')",
        )
        completed = count(
            conn,
            "SELECT COUNT(DISTINCT record_id) FROM analysis_results WHERE validation_status='ok' "
            "AND reportable=1",
        )
        cached = count(conn, "SELECT COUNT(*) FROM result_cache")
        mock_completed = count(
            conn,
            "SELECT COUNT(*) FROM analysis_results WHERE is_mock=1 AND validation_status='ok'",
        )
    finally:
        conn.close()

    approved = approved_override if approved_override is not None else counts["approved"]
    remaining = max(0, approved)  # estimator before a run; cache hits reduce live requests later
    # Rough token estimates (not measured): ~120 in / ~700 out per record
    est_in = remaining * 120
    est_out = remaining * 700
    days = estimate_days(remaining, q.usable_daily_requests)
    return {
        "actual": {
            "total_records": counts["records"],
            "candidates": counts["candidates"],
            "cleaned_proxy": cleaned,
            "approved": approved,
            "denied_or_unapproved": max(0, counts["records"] - approved),
            "privacy_holds": counts["privacy_holds"],
            "reportable_completed": completed,
            "mock_completed": mock_completed,
            "cached_entries": cached,
        },
        "estimates": {
            "api_requests_if_all_uncached": remaining,
            "input_tokens_rough": est_in,
            "output_tokens_rough": est_out,
            "days_at_usable_daily": days,
            "note": "Estimates assume one request per approved record and configured free-tier caps.",
        },
        "quota": {
            "day": q.day,
            "requests_per_day_configured": q.requests_per_day,
            "reserved_eval": q.reserved_eval,
            "reserved_demo": q.reserved_demo,
            "usable_daily_requests": q.usable_daily_requests,
            "remaining_requests_today": q.remaining_requests,
            "free_quota_verified": q.free_quota_verified,
            "live_allowed": q.live_allowed,
            "block_reason": q.block_reason,
            "disclaimer": "Configured caps are local controls, not guaranteed provider entitlements.",
        },
    }


def status_dashboard(db_path: str, run_id: str | None = None) -> dict:
    rid = run_id or latest_run_id(db_path)
    q = snapshot(db_path)
    plan = plan_estimate(db_path)
    if not rid:
        return {"ok": True, "run": None, "plan": plan, "quota": q.__dict__}
    run = get_run(db_path, rid)
    jobs = job_counts(db_path, rid)
    done = jobs.get("completed", 0) + jobs.get("cached", 0) + jobs.get("skipped", 0)
    total = jobs.get("total", 0) or 1
    pct = round(100.0 * done / total, 2)
    conn = connect(db_path)
    try:
        tokens_in = fetchone(
            conn,
            "SELECT COALESCE(SUM(input_tokens),0) AS n FROM jobs WHERE run_id=?",
            (rid,),
        )["n"]
        tokens_out = fetchone(
            conn,
            "SELECT COALESCE(SUM(output_tokens),0) AS n FROM jobs WHERE run_id=?",
            (rid,),
        )["n"]
        events = [
            dict(r)
            for r in fetchall(
                conn,
                "SELECT event_type, detail, created_at FROM run_events WHERE run_id=? "
                "ORDER BY event_id DESC LIMIT 10",
                (rid,),
            )
        ]
    finally:
        conn.close()
    return {
        "ok": True,
        "run": {
            "run_id": rid,
            "status": run["status"] if run else None,
            "mode": run["mode"] if run else None,
            "fixture_label": run["fixture_label"] if run else None,
            "prompt_version": run["prompt_version"] if run else None,
            "schema_version": run["schema_version"] if run else None,
            "model": run["model"] if run else None,
            "jobs": jobs,
            "percent_complete": pct,
            "tokens": {"input": int(tokens_in), "output": int(tokens_out)},
            "recent_events": events,
        },
        "plan": plan,
        "quota": {
            "remaining_requests_today": q.remaining_requests,
            "usable_daily_requests": q.usable_daily_requests,
            "free_quota_verified": q.free_quota_verified,
            "live_allowed": q.live_allowed,
        },
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
    }


def export_processing_log(db_path: str, run_id: str, out_path: str | Path) -> Path:
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    conn = connect(db_path)
    try:
        jobs = fetchall(
            conn,
            "SELECT job_id, record_id, revision, state, attempts, error_code, result_kind, "
            "input_tokens, output_tokens, updated_at FROM jobs WHERE run_id=? ORDER BY job_id",
            (run_id,),
        )
        # Never include feedback text
        payload = {
            "run_id": run_id,
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "jobs": [dict(j) for j in jobs],
        }
        out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        return out
    finally:
        conn.close()
