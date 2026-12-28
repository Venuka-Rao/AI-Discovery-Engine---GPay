"""Golden-set labelling and evaluation (local SQLite; labels never sent to inference)."""

from __future__ import annotations

import csv
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from researcher.db import connect, fetchall, fetchone, init_db
from researcher.evaluation import compute_evaluation, evaluation_markdown

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_GOLDEN_CSV = ROOT / "private" / "golden_set.csv"
SET_ID = "golden_v1"
APPROVAL_SCOPE = "golden_evaluation"
DEFAULT_REVIEWER = "blind_reviewer"
LABEL_FIELDS = (
    "relevance",
    "primary_theme",
    "sentiment",
    "user_role",
    "settlement_status",
    "settlement_timing",
    "notes",
    "uncertainty_flags",
    "prior_exposure",
)


def _utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _record_id_from_row(row: dict[str, str]) -> str:
    return (row.get("record_id") or row.get("\ufeffrecord_id") or "").strip()


def load_golden_set(csv_path: str | Path | None = None) -> list[dict[str, str]]:
    path = Path(csv_path) if csv_path else DEFAULT_GOLDEN_CSV
    text = path.read_text(encoding="utf-8-sig")
    rows: list[dict[str, str]] = []
    for row in csv.DictReader(text.splitlines()):
        rid = _record_id_from_row(row)
        if not rid:
            continue
        rows.append(
            {
                "record_id": rid,
                "source": (row.get("source") or "").strip(),
                "feedback_text": (row.get("feedback_text") or "").strip(),
            }
        )
    return rows


def golden_record_ids(csv_path: str | Path | None = None) -> list[str]:
    return [r["record_id"] for r in load_golden_set(csv_path)]


def _row_to_label(row: Any) -> dict[str, Any]:
    return {
        "set_id": row["set_id"],
        "record_id": row["record_id"],
        "reviewer": row["reviewer"],
        "relevance": row["relevance"],
        "primary_theme": row["primary_theme"],
        "sentiment": row["sentiment"],
        "user_role": row["user_role"],
        "settlement_status": row["settlement_status"],
        "settlement_timing": row["settlement_timing"],
        "notes": row["notes"],
        "uncertainty_flags": row["uncertainty_flags"],
        "prior_exposure": bool(row["prior_exposure"]),
        "locked_at": row["locked_at"],
        "updated_at": row["updated_at"],
    }


def load_human_labels(
    db_path: str,
    *,
    set_id: str = SET_ID,
    reviewer: str = DEFAULT_REVIEWER,
) -> dict[str, dict[str, Any]]:
    init_db(db_path)
    conn = connect(db_path)
    try:
        rows = fetchall(
            conn,
            "SELECT * FROM human_labels WHERE set_id=? AND reviewer=?",
            (set_id, reviewer),
        )
        return {row["record_id"]: _row_to_label(row) for row in rows}
    finally:
        conn.close()


def save_human_label(
    db_path: str,
    record_id: str,
    fields: dict[str, Any],
    *,
    set_id: str = SET_ID,
    reviewer: str = DEFAULT_REVIEWER,
) -> None:
    init_db(db_path)
    now = _utc_now()
    conn = connect(db_path)
    try:
        existing = fetchone(
            conn,
            "SELECT locked_at FROM human_labels WHERE set_id=? AND record_id=? AND reviewer=?",
            (set_id, record_id, reviewer),
        )
        if existing and existing["locked_at"]:
            raise ValueError("label_locked")
        prior = 1 if fields.get("prior_exposure") in (True, 1, "1", "on", "yes") else 0
        conn.execute(
            """
            INSERT INTO human_labels(
              set_id, record_id, reviewer, relevance, primary_theme, sentiment,
              user_role, settlement_status, settlement_timing, notes, uncertainty_flags,
              prior_exposure, locked_at, updated_at
            ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(set_id, record_id, reviewer) DO UPDATE SET
              relevance=excluded.relevance,
              primary_theme=excluded.primary_theme,
              sentiment=excluded.sentiment,
              user_role=excluded.user_role,
              settlement_status=excluded.settlement_status,
              settlement_timing=excluded.settlement_timing,
              notes=excluded.notes,
              uncertainty_flags=excluded.uncertainty_flags,
              prior_exposure=excluded.prior_exposure,
              updated_at=excluded.updated_at
            WHERE locked_at IS NULL
            """,
            (
                set_id,
                record_id,
                reviewer,
                fields.get("relevance"),
                fields.get("primary_theme"),
                fields.get("sentiment"),
                fields.get("user_role"),
                fields.get("settlement_status"),
                fields.get("settlement_timing"),
                fields.get("notes"),
                fields.get("uncertainty_flags"),
                prior,
                None,
                now,
            ),
        )
        conn.commit()
    finally:
        conn.close()


def import_human_labels(
    db_path: str,
    labels: list[dict[str, Any]],
    *,
    set_id: str = SET_ID,
    reviewer: str = DEFAULT_REVIEWER,
) -> int:
    """Import labels; rejects duplicate record_ids in the batch."""
    seen: set[str] = set()
    for item in labels:
        rid = (item.get("record_id") or "").strip()
        if not rid:
            raise ValueError("missing_record_id")
        if rid in seen:
            raise ValueError(f"duplicate_record_id:{rid}")
        seen.add(rid)
    for item in labels:
        rid = (item.get("record_id") or "").strip()
        save_human_label(db_path, rid, item, set_id=set_id, reviewer=reviewer)
    return len(seen)


def lock_all_labels(
    db_path: str,
    *,
    set_id: str = SET_ID,
    reviewer: str = DEFAULT_REVIEWER,
    expected_ids: list[str] | None = None,
) -> dict[str, Any]:
    from researcher.evaluation import label_is_complete

    expected_ids = expected_ids or golden_record_ids()
    labels = load_human_labels(db_path, set_id=set_id, reviewer=reviewer)
    missing = [rid for rid in expected_ids if rid not in labels or not label_is_complete(labels[rid])]
    if missing:
        return {"ok": False, "error": "incomplete_labels", "missing": missing}
    now = _utc_now()
    conn = connect(db_path)
    try:
        conn.execute(
            "UPDATE human_labels SET locked_at=?, updated_at=? "
            "WHERE set_id=? AND reviewer=? AND locked_at IS NULL",
            (now, now, set_id, reviewer),
        )
        conn.execute(
            "INSERT INTO meta(key, value) VALUES(?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (f"{set_id}_labels_locked_at", now),
        )
        conn.commit()
        return {"ok": True, "locked_at": now, "count": len(expected_ids)}
    finally:
        conn.close()


def labels_progress(
    db_path: str,
    *,
    set_id: str = SET_ID,
    reviewer: str = DEFAULT_REVIEWER,
    golden_n: int | None = None,
) -> dict[str, Any]:
    from researcher.evaluation import label_is_complete

    golden_n = golden_n if golden_n is not None else len(golden_record_ids())
    labels = load_human_labels(db_path, set_id=set_id, reviewer=reviewer)
    complete = sum(1 for row in labels.values() if label_is_complete(row))
    locked_rows = [row for row in labels.values() if row.get("locked_at")]
    all_locked = len(locked_rows) >= golden_n and complete >= golden_n
    return {
        "golden_n": golden_n,
        "saved_n": len(labels),
        "complete_n": complete,
        "all_locked": all_locked,
        "locked_at": locked_rows[0]["locked_at"] if all_locked and locked_rows else None,
    }


def generate_label_bundle(
    db_path: str,
    csv_path: str | Path | None = None,
) -> list[dict[str, str]]:
    """Local-only bundle for blind UI (no human labels, no AI)."""
    text_by_id: dict[str, str] = {}
    conn = connect(db_path)
    try:
        for row in fetchall(conn, "SELECT record_id, text_raw FROM records"):
            text_by_id[row["record_id"]] = row["text_raw"]
    finally:
        conn.close()

    bundle: list[dict[str, str]] = []
    for item in load_golden_set(csv_path):
        rid = item["record_id"]
        feedback = item["feedback_text"] or text_by_id.get(rid, "")
        bundle.append(
            {
                "record_id": rid,
                "source": item["source"],
                "feedback_text": feedback,
            }
        )
    return bundle


def fetch_ai_predictions_golden(
    db_path: str,
    record_ids: list[str],
) -> dict[str, dict[str, Any]]:
    import json

    if not record_ids:
        return {}
    init_db(db_path)
    conn = connect(db_path)
    try:
        placeholders = ",".join("?" * len(record_ids))
        sql = f"""
            SELECT ar.record_id, ar.validated_json
            FROM analysis_results ar
            INNER JOIN (
              SELECT ar2.record_id, MAX(ar2.analysis_id) AS max_id
              FROM analysis_results ar2
              JOIN approvals ap ON ap.record_id = ar2.record_id
                AND ap.revision = ar2.revision
                AND ap.approval_scope = ?
                AND ap.revoked_at IS NULL
                AND ap.status = 'approved'
              WHERE ar2.validation_status = 'ok'
                AND ar2.is_mock = 0
                AND ar2.record_id IN ({placeholders})
              GROUP BY ar2.record_id
            ) latest ON ar.analysis_id = latest.max_id
            """
        params: tuple[Any, ...] = (APPROVAL_SCOPE, *record_ids)
        rows = fetchall(conn, sql, params)
        out: dict[str, dict[str, Any]] = {}
        for row in rows:
            try:
                out[row["record_id"]] = json.loads(row["validated_json"])
            except json.JSONDecodeError:
                continue
        return out
    finally:
        conn.close()


def fetch_source_texts(db_path: str, record_ids: list[str]) -> dict[str, str]:
    if not record_ids:
        return {}
    conn = connect(db_path)
    try:
        placeholders = ",".join("?" * len(record_ids))
        rows = fetchall(
            conn,
            f"SELECT record_id, text_raw FROM records WHERE record_id IN ({placeholders})",
            tuple(record_ids),
        )
        return {row["record_id"]: row["text_raw"] or "" for row in rows}
    finally:
        conn.close()


def build_evaluation_report(
    db_path: str,
    csv_path: str | Path | None = None,
) -> tuple[dict[str, Any], str]:
    golden = load_golden_set(csv_path)
    ids = [g["record_id"] for g in golden]
    golden_n = len(ids)
    progress = labels_progress(db_path, golden_n=golden_n)
    labels = load_human_labels(db_path)
    all_labelled = progress["complete_n"] >= golden_n
    labels_locked = progress["all_locked"]

    # Count AI availability without exposing predictions until labels are locked.
    ai_available = fetch_ai_predictions_golden(db_path, ids)
    ai_by_id: dict[str, dict[str, Any]] = ai_available if labels_locked else {}

    source_by_id = fetch_source_texts(db_path, ids)
    report = compute_evaluation(
        golden_n=golden_n,
        human_labels=labels,
        ai_by_id=ai_by_id,
        source_by_id=source_by_id,
        labels_locked=labels_locked,
        all_golden_labelled=all_labelled,
    )
    report["set_id"] = SET_ID
    report["approval_scope"] = APPROVAL_SCOPE
    report["labels_locked"] = labels_locked
    report["ai_predictions_available"] = len(ai_available)
    report["ai_predictions_missing_ids"] = sorted(set(ids) - set(ai_available))
    md = evaluation_markdown(report)
    return report, md


def write_evaluation_report(
    db_path: str,
    out_path: str | Path,
    csv_path: str | Path | None = None,
) -> Path:
    _report, md = build_evaluation_report(db_path, csv_path)
    path = Path(out_path)
    path.write_text(md, encoding="utf-8")
    return path