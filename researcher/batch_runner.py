"""Offline-first batch orchestrator. Live mode blocked unless explicitly enabled + verified."""

from __future__ import annotations

import json
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from researcher.approval_manager import list_eligible
from researcher.cache import get_cached, make_cache_key, put_cached, settings_digest
from researcher.db import connect, init_db
from researcher.privacy import digest_text
from researcher.queue import (
    claim_next_job,
    complete_job,
    create_run,
    enqueue_jobs,
    get_run,
    maybe_complete_run,
    requeue_failed,
    set_run_status,
)
from researcher.quota_manager import backoff_seconds, ensure_quota_config, record_usage, snapshot
from researcher.run_monitor import plan_estimate, status_dashboard

ROOT = Path(__file__).resolve().parents[1]
WORKER = Path(__file__).resolve().parent / "worker.mjs"
DEFAULT_MODEL = "openai/gpt-oss-20b"
PROMPT_VERSION = "2.0"
SCHEMA_VERSION = "2.0"


def _utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _node_bin() -> str:
    return "node"


def call_worker(payload: dict[str, Any], *, timeout: float = 60.0) -> dict[str, Any]:
    proc = subprocess.run(
        [_node_bin(), str(WORKER)],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        timeout=timeout,
        cwd=str(ROOT),
        check=False,
    )
    raw = (proc.stdout or "").strip()
    if not raw:
        return {
            "ok": False,
            "error_code": "worker_empty",
            "error": (proc.stderr or "empty worker output")[:500],
        }
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return {"ok": False, "error_code": "worker_bad_json", "error": raw[:500]}


def store_result(
    db_path: str,
    *,
    run_id: str,
    job_id: int,
    record_id: str,
    revision: int,
    cache_key: str,
    analysis: dict,
    model: str,
    prompt_version: str,
    schema_version: str,
    is_mock: bool,
    is_synthetic: bool,
    reportable: bool,
) -> None:
    now = _utc_now()
    conn = connect(db_path)
    try:
        conn.execute(
            "INSERT INTO analysis_results(run_id, job_id, record_id, revision, cache_key, "
            "validated_json, validation_status, model, prompt_version, schema_version, "
            "is_synthetic, is_mock, reportable, created_at) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                run_id,
                job_id,
                record_id,
                revision,
                cache_key,
                json.dumps(analysis, ensure_ascii=False),
                "ok",
                model,
                prompt_version,
                schema_version,
                1 if is_synthetic else 0,
                1 if is_mock else 0,
                1 if reportable else 0,
                now,
            ),
        )
        conn.commit()
    finally:
        conn.close()


def plan(db_path: str) -> dict:
    init_db(db_path)
    ensure_quota_config(db_path)
    return plan_estimate(db_path)


def start_run(
    db_path: str,
    *,
    mock: bool = True,
    live: bool = False,
    limit: int | None = 10,
    batch_size: int = 1,
    fixture_label: str | None = "synthetic",
    model: str = DEFAULT_MODEL,
    prompt_version: str = PROMPT_VERSION,
    schema_version: str = SCHEMA_VERSION,
    scenario: str = "ok",
    settings: dict | None = None,
    record_ids: list[str] | None = None,
    approval_scope: str = "private_analysis",
) -> dict:
    init_db(db_path)
    ensure_quota_config(db_path)
    if live and not mock:
        q = snapshot(db_path)
        if not q.live_allowed:
            return {
                "ok": False,
                "error": "live_blocked",
                "reason": q.block_reason or "live_not_allowed",
                "hint": "Mock mode is required until free quota is verified and approvals exist.",
            }
        mode = "live"
    else:
        mode = "mock"

    eligible = list_eligible(db_path, approval_scope=approval_scope)
    if record_ids:
        wanted = set(record_ids)
        eligible = [row for row in eligible if row["record_id"] in wanted]
    if not eligible:
        return {"ok": False, "error": "no_approved_records"}
    if limit is not None:
        eligible = eligible[: max(0, limit)]

    settings = settings or {"temperature": 0}
    sdigest = settings_digest(settings)
    run_id = create_run(
        db_path,
        mode=mode,
        prompt_version=prompt_version,
        schema_version=schema_version,
        model=model,
        settings_digest=sdigest,
        fixture_label=fixture_label,
        limit_n=limit,
        batch_size=batch_size,
        max_retries=3,
    )

    jobs = []
    for item in eligible:
        ck = make_cache_key(
            text_digest=item["text_digest"],
            model=model,
            prompt_version=prompt_version,
            schema_version=schema_version,
            settings=settings,
        )
        jobs.append(
            {
                "record_id": item["record_id"],
                "revision": item["revision"],
                "cache_key": ck,
                "sanitised_text": item["sanitised_text"],
                "text_digest": item["text_digest"],
            }
        )
    enqueue_jobs(db_path, run_id, jobs)

    # Persist scenario on run notes for mock tests
    conn = connect(db_path)
    try:
        conn.execute(
            "UPDATE analysis_runs SET notes=? WHERE run_id=?",
            (json.dumps({"scenario": scenario, "settings": settings}), run_id),
        )
        conn.commit()
    finally:
        conn.close()

    processed = process_run(db_path, run_id, stop_on_pause=True)
    return {"ok": True, "run_id": run_id, "mode": mode, "enqueued": len(jobs), **processed}


def process_run(db_path: str, run_id: str, *, stop_on_pause: bool = True, max_jobs: int | None = None) -> dict:
    run = get_run(db_path, run_id)
    if not run:
        return {"ok": False, "error": "run_not_found"}
    notes = {}
    try:
        notes = json.loads(run.get("notes") or "{}")
    except json.JSONDecodeError:
        notes = {}
    scenario = notes.get("scenario") or "ok"
    settings = notes.get("settings") or {}
    default_synthetic = run.get("fixture_label") == "synthetic"
    done = 0
    cache_hits = 0
    failed = 0
    provider_calls = 0

    while True:
        run = get_run(db_path, run_id)
        if not run:
            break
        if run["status"] in {"paused", "cancelled"}:
            break
        job = claim_next_job(db_path, run_id)
        if not job:
            maybe_complete_run(db_path, run_id)
            break

        # Load sanitised text without exporting identifiers to logs
        conn = connect(db_path)
        try:
            row = conn.execute(
                "SELECT text_raw FROM records WHERE record_id=? AND revision=?",
                (job["record_id"], job["revision"]),
            ).fetchone()
        finally:
            conn.close()
        if not row:
            complete_job(db_path, job["job_id"], state="failed", error_code="missing_record")
            failed += 1
            continue

        from researcher.approval_manager import sanitise_for_inference

        sanitised = sanitise_for_inference(row["text_raw"])
        text_digest = digest_text(sanitised)
        cache_key = job["cache_key"] or make_cache_key(
            text_digest=text_digest,
            model=run["model"],
            prompt_version=run["prompt_version"],
            schema_version=run["schema_version"],
            settings=settings,
        )

        cached = get_cached(db_path, cache_key)
        # Live runs must not reuse mock cache entries — those are offline fixtures only.
        if cached and run["mode"] == "live" and cached.get("is_mock"):
            cached = None
        if cached:
            store_result(
                db_path,
                run_id=run_id,
                job_id=job["job_id"],
                record_id=job["record_id"],
                revision=job["revision"],
                cache_key=cache_key,
                analysis=cached["analysis"],
                model=cached["model"],
                prompt_version=cached["prompt_version"],
                schema_version=cached["schema_version"],
                is_mock=cached["is_mock"],
                is_synthetic=cached["is_synthetic"],
                reportable=False if cached["is_mock"] or cached["is_synthetic"] else True,
            )
            complete_job(
                db_path,
                job["job_id"],
                state="cached",
                cache_key=cache_key,
                result_kind="cached",
                input_tokens=0,
                output_tokens=0,
            )
            cache_hits += 1
            done += 1
        else:
            if run["mode"] == "live":
                q = snapshot(db_path)
                if not q.live_allowed:
                    complete_job(
                        db_path,
                        job["job_id"],
                        state="deferred",
                        error_code=q.block_reason or "quota_block",
                    )
                    set_run_status(db_path, run_id, "paused", detail=q.block_reason or "quota")
                    break

            payload = {
                "text": sanitised,
                "mode": run["mode"],
                "scenario": scenario,
                "model": run["model"],
                "prompt_version": run["prompt_version"],
                "schema_version": run["schema_version"],
                "is_synthetic": run.get("fixture_label") == "synthetic",
            }
            result = call_worker(payload)
            provider_calls += 1
            # Free-tier Groq TPM (~8k/min) cannot sustain back-to-back V2 calls.
            if run["mode"] == "live":
                time.sleep(45.0)

            if not result.get("ok"):
                code = result.get("error_code") or "failed"
                if code in {"quota_429", "http_429"}:
                    complete_job(
                        db_path,
                        job["job_id"],
                        state="deferred",
                        error_code=code,
                        error_detail=result.get("error"),
                    )
                    # Bounded backoff then pause run for resume
                    time.sleep(min(1.0, backoff_seconds(job["attempts"], result.get("retry_after"))))
                    set_run_status(db_path, run_id, "paused", detail=code)
                    failed += 1
                    break
                if code == "validation_failed":
                    complete_job(
                        db_path,
                        job["job_id"],
                        state="review",
                        error_code=code,
                        error_detail=";".join(result.get("validationErrors") or [])[:500],
                        result_kind=run["mode"],
                    )
                    failed += 1
                elif code == "privacy_hold":
                    complete_job(
                        db_path,
                        job["job_id"],
                        state="privacy_hold",
                        error_code=code,
                    )
                    failed += 1
                else:
                    state = "failed" if job["attempts"] >= job["max_attempts"] else "pending"
                    # If attempts exhausted -> failed; else leave pending for retry
                    if job["attempts"] >= job["max_attempts"]:
                        complete_job(
                            db_path,
                            job["job_id"],
                            state="failed",
                            error_code=code,
                            error_detail=str(result.get("error") or "")[:500],
                        )
                        failed += 1
                    else:
                        complete_job(
                            db_path,
                            job["job_id"],
                            state="pending",
                            error_code=code,
                            error_detail=str(result.get("error") or "")[:500],
                        )
                record_usage(db_path, requests=1, mock=(run["mode"] == "mock"))
            else:
                analysis = result["analysis"]
                put_cached(
                    db_path,
                    cache_key=cache_key,
                    text_digest=text_digest,
                    model=result.get("model") or run["model"],
                    prompt_version=result.get("prompt_version") or run["prompt_version"],
                    schema_version=result.get("schema_version") or run["schema_version"],
                    settings=settings,
                    analysis=analysis,
                    is_mock=bool(result.get("is_mock", run["mode"] == "mock")),
                    is_synthetic=bool(result.get("is_synthetic", default_synthetic)),
                    created_at=_utc_now(),
                )
                store_result(
                    db_path,
                    run_id=run_id,
                    job_id=job["job_id"],
                    record_id=job["record_id"],
                    revision=job["revision"],
                    cache_key=cache_key,
                    analysis=analysis,
                    model=result.get("model") or run["model"],
                    prompt_version=result.get("prompt_version") or run["prompt_version"],
                    schema_version=result.get("schema_version") or run["schema_version"],
                    is_mock=bool(result.get("is_mock", True)),
                    is_synthetic=bool(result.get("is_synthetic", default_synthetic)),
                    reportable=bool(result.get("reportable", False)),
                )
                complete_job(
                    db_path,
                    job["job_id"],
                    state="completed",
                    cache_key=cache_key,
                    result_kind=result.get("result_kind") or run["mode"],
                    input_tokens=int(result.get("tokens_input") or 0),
                    output_tokens=int(result.get("tokens_output") or 0),
                )
                record_usage(
                    db_path,
                    requests=1,
                    input_tokens=int(result.get("tokens_input") or 0),
                    output_tokens=int(result.get("tokens_output") or 0),
                    mock=(run["mode"] == "mock"),
                )
                done += 1

        if max_jobs is not None and (done + cache_hits + failed) >= max_jobs:
            break

    maybe_complete_run(db_path, run_id)
    dash = status_dashboard(db_path, run_id)
    return {
        "ok": True,
        "processed": done,
        "cache_hits": cache_hits,
        "failed_or_review": failed,
        "provider_calls": provider_calls,
        "status": dash,
    }


def resume_run(db_path: str, run_id: str | None = None) -> dict:
    from researcher.queue import latest_run_id

    rid = run_id or latest_run_id(db_path)
    if not rid:
        return {"ok": False, "error": "no_run"}
    set_run_status(db_path, rid, "running", detail="resume")
    return {"ok": True, "run_id": rid, **process_run(db_path, rid)}


def pause_run(db_path: str, run_id: str | None = None) -> dict:
    from researcher.queue import latest_run_id

    rid = run_id or latest_run_id(db_path)
    if not rid:
        return {"ok": False, "error": "no_run"}
    set_run_status(db_path, rid, "paused", detail="user_pause")
    return {"ok": True, "run_id": rid, "status": "paused"}


def cancel_run(db_path: str, run_id: str | None = None) -> dict:
    from researcher.queue import latest_run_id

    rid = run_id or latest_run_id(db_path)
    if not rid:
        return {"ok": False, "error": "no_run"}
    set_run_status(db_path, rid, "cancelled", detail="user_cancel")
    return {"ok": True, "run_id": rid, "status": "cancelled"}


def retry_failed_run(db_path: str, run_id: str | None = None) -> dict:
    from researcher.queue import latest_run_id

    rid = run_id or latest_run_id(db_path)
    if not rid:
        return {"ok": False, "error": "no_run"}
    n = requeue_failed(db_path, rid)
    out = process_run(db_path, rid) if n else {"processed": 0}
    return {"ok": True, "run_id": rid, "requeued": n, **out}
