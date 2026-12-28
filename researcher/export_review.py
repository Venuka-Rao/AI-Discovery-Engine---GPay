"""Export a local review CSV. Includes redacted text for researcher review only."""

from __future__ import annotations

import csv
from pathlib import Path

from researcher import FRESH_RULES, HISTORICAL_RULES
from researcher.db import connect, fetchall
from researcher.privacy import redact_for_local_review


def export_review(
    db_path: str | Path,
    out_path: str | Path,
    *,
    include_rejected_sample: int = 50,
    prefer_historical: bool = True,
) -> dict[str, int]:
    """Write private/review.csv-style manifest with approval status default denied.

    Never prints feedback. Output file stays under private/ for local use.
    """
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    rules = HISTORICAL_RULES if prefer_historical else FRESH_RULES

    conn = connect(db_path)
    try:
        # Latest disposition per record for chosen rules version
        rows = fetchall(
            conn,
            """
            SELECT r.record_id, r.revision, r.origin, r.platform, r.thread_id,
                   r.text_raw, r.truncation_flag, d.decision, d.reason, d.duplicate_of,
                   a.status AS approval_status, a.approval_scope, a.reason AS approval_reason
            FROM records r
            JOIN dispositions d
              ON d.record_id = r.record_id AND d.revision = r.revision
             AND d.rules_version = ?
             AND d.event_id = (
                 SELECT MAX(event_id) FROM dispositions d2
                 WHERE d2.record_id = r.record_id AND d2.revision = r.revision
                   AND d2.rules_version = ? AND d2.stage IN ('screen','reconcile')
             )
            LEFT JOIN approvals a
              ON a.record_id = r.record_id AND a.revision = r.revision
             AND a.approval_scope = 'private_analysis' AND a.revoked_at IS NULL
            ORDER BY r.record_id
            """,
            (rules, rules),
        )

        candidates = [r for r in rows if r["decision"] == "candidate"]
        rejected = [r for r in rows if r["decision"] != "candidate"]
        # Stable sample of rejected for false-negative audit
        rejected_sample = rejected[:include_rejected_sample]

        privacy = {
            (row["record_id"], row["flag_type"]): row["severity"]
            for row in fetchall(
                conn,
                "SELECT record_id, flag_type, severity FROM privacy_flags",
            )
        }

        fieldnames = [
            "record_id",
            "revision",
            "source",
            "platform",
            "thread_id",
            "decision",
            "reason",
            "duplicate_of",
            "rules_version",
            "approval_scope",
            "approval_status",
            "approval_reason",
            "privacy_hold",
            "truncation_flag",
            "include_for_fn_audit",
            "feedback_redacted",
        ]

        written = 0
        with out_path.open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            selected_rejected_ids = {r["record_id"] for r in rejected_sample}
            export_rows = candidates + rejected_sample
            for r in export_rows:
                hold = any(
                    privacy.get((r["record_id"], ft)) == "hold"
                    for ft in ("email", "url", "phone_or_digits", "handle", "upi_like")
                )
                writer.writerow(
                    {
                        "record_id": r["record_id"],
                        "revision": r["revision"],
                        "source": r["origin"],
                        "platform": r["platform"],
                        "thread_id": r["thread_id"],
                        "decision": r["decision"],
                        "reason": r["reason"],
                        "duplicate_of": r["duplicate_of"] or "",
                        "rules_version": rules,
                        "approval_scope": r["approval_scope"] or "private_analysis",
                        "approval_status": r["approval_status"] or "denied",
                        "approval_reason": r["approval_reason"] or "default_no_inference",
                        "privacy_hold": "yes" if hold else "no",
                        "truncation_flag": r["truncation_flag"],
                        "include_for_fn_audit": (
                            "yes" if r["record_id"] in selected_rejected_ids and r["decision"] != "candidate" else "no"
                        ),
                        "feedback_redacted": redact_for_local_review(r["text_raw"]),
                    }
                )
                written += 1

        return {
            "written": written,
            "candidates": len(candidates),
            "rejected_sample": len(rejected_sample),
            "rules_version": 1 if prefer_historical else 0,
        }
    finally:
        conn.close()
