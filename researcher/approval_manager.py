"""Approval workflow for inference eligibility. Default remains denied."""

from __future__ import annotations

import csv
import hashlib
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from researcher.db import connect, count, fetchall, fetchone
from researcher.privacy import digest_text, scan_privacy

EMAIL_RE = re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.I)
URL_RE = re.compile(r"https?://|www\.", re.I)
PHONE_RE = re.compile(r"(?:\+?\d[\d .()+-]{7,}\d)")


def _utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def sanitise_for_inference(text: str) -> str:
    """Strip obvious contact patterns for provider-bound text. Original stays in DB."""
    out = EMAIL_RE.sub("[REDACTED_EMAIL]", text or "")
    out = URL_RE.sub("[REDACTED_URL]", out)
    out = PHONE_RE.sub("[REDACTED_NUMBER]", out)
    return out.strip()


@dataclass
class ApprovalResult:
    approved: int = 0
    held: int = 0
    denied: int = 0
    skipped: int = 0
    revoked: int = 0


def _active_approval(conn, record_id: str, revision: int, approval_scope: str = "private_analysis"):
    return fetchone(
        conn,
        "SELECT * FROM approvals WHERE record_id=? AND revision=? "
        "AND approval_scope=? AND revoked_at IS NULL "
        "ORDER BY approval_id DESC LIMIT 1",
        (record_id, revision, approval_scope),
    )


def _privacy_hold(conn, record_id: str, revision: int, text: str) -> bool:
    row = fetchone(
        conn,
        "SELECT COUNT(*) AS n FROM privacy_flags WHERE record_id=? AND revision=? "
        "AND severity='hold'",
        (record_id, revision),
    )
    if row and int(row["n"]) > 0:
        return True
    findings = scan_privacy(text, record_id=record_id)
    return any(f.severity == "hold" for f in findings)


def approve_records(
    db_path: str,
    *,
    record_ids: list[str] | None = None,
    limit: int | None = None,
    actor: str = "researcher",
    reason: str = "explicit_approval",
    candidates_only: bool = True,
    approval_scope: str = "private_analysis",
) -> ApprovalResult:
    """Explicitly approve sanitised records for future inference. Never automatic."""
    result = ApprovalResult()
    now = _utc_now()
    conn = connect(db_path)
    try:
        sql = (
            "SELECT r.record_id, r.revision, r.text_raw, r.text_version FROM records r"
        )
        params: list = []
        if candidates_only:
            sql += (
                " JOIN dispositions d ON d.record_id=r.record_id AND d.revision=r.revision "
                "AND d.rules_version='historical_v1' AND d.decision='candidate'"
            )
        if record_ids:
            placeholders = ",".join("?" * len(record_ids))
            sql += f" WHERE r.record_id IN ({placeholders})"
            params.extend(record_ids)
        sql += " ORDER BY r.record_id"
        if limit:
            sql += " LIMIT ?"
            params.append(limit)

        rows = fetchall(conn, sql, tuple(params))
        for row in rows:
            rid, rev, text = row["record_id"], row["revision"], row["text_raw"]
            sanitised = sanitise_for_inference(text)
            digest = digest_text(sanitised)

            if _privacy_hold(conn, rid, rev, text) or _privacy_hold(conn, rid, rev, sanitised):
                # Keep denied / mark hold via approval_events
                conn.execute(
                    "INSERT INTO approval_events(record_id, revision, action, "
                    "sanitised_text_digest, actor, reason, created_at) "
                    "VALUES(?,?,?,?,?,?,?)",
                    (rid, rev, "hold", digest, actor, "privacy_hold", now),
                )
                result.held += 1
                continue

            existing = _active_approval(conn, rid, rev, approval_scope)
            if existing and existing["status"] == "approved" and existing["sanitised_text_digest"] == digest:
                result.skipped += 1
                continue

            if existing:
                conn.execute(
                    "UPDATE approvals SET revoked_at=? WHERE approval_id=?",
                    (now, existing["approval_id"]),
                )
                conn.execute(
                    "INSERT INTO approval_events(record_id, revision, action, "
                    "sanitised_text_digest, actor, reason, created_at) "
                    "VALUES(?,?,?,?,?,?,?)",
                    (rid, rev, "revoke", existing["sanitised_text_digest"], actor, "superseded", now),
                )

            conn.execute(
                "INSERT INTO approvals(record_id, revision, sanitised_text_digest, "
                "approval_scope, status, reason, reviewer, created_at, revoked_at) "
                "VALUES(?,?,?,?,?,?,?,?,?)",
                (rid, rev, digest, approval_scope, "approved", reason, actor, now, None),
            )
            conn.execute(
                "INSERT INTO approval_events(record_id, revision, action, "
                "sanitised_text_digest, actor, reason, created_at) "
                "VALUES(?,?,?,?,?,?,?)",
                (rid, rev, "approve", digest, actor, reason, now),
            )
            result.approved += 1
        conn.commit()
        return result
    finally:
        conn.close()


def approve_synthetic_fixture(
    db_path: str,
    fixture_csv: str | Path,
    *,
    actor: str = "researcher",
) -> ApprovalResult:
    """Import synthetic rows if needed and approve them for mock runs."""
    path = Path(fixture_csv)
    text = path.read_text(encoding="utf-8-sig")
    reader = csv.DictReader(text.splitlines())
    ids = []
    now = _utc_now()
    conn = connect(db_path)
    try:
        # Ensure a synthetic import batch exists
        import_id = "synthetic-fixture"
        existing_import = fetchone(conn, "SELECT import_id FROM imports WHERE import_id=?", (import_id,))
        if not existing_import:
            conn.execute(
                "INSERT INTO imports(import_id, file_path, file_fingerprint, mapping_version, "
                "imported_at, input_count, accepted_count, quarantined_count, dry_run) "
                "VALUES(?,?,?,?,?,?,?,?,0)",
                (import_id, str(path), hashlib.sha256(text.encode()).hexdigest(), "synthetic", now, 0, 0, 0),
            )
        accepted = 0
        for row in reader:
            rid = (row.get("record_id") or "").strip()
            feedback = (row.get("feedback_text") or "").strip()
            if not rid or not feedback:
                continue
            ids.append(rid)
            exists = fetchone(conn, "SELECT record_id FROM records WHERE record_id=?", (rid,))
            if exists:
                continue
            sanitised = sanitise_for_inference(feedback)
            digest = digest_text(sanitised)
            norm = " ".join(sanitised.casefold().split())
            conn.execute(
                "INSERT INTO records(record_id, revision, import_id, origin, platform, thread_id, "
                "source_ref, source_url, rating, published_date, context, text_raw, text_normalised, "
                "text_version, language, truncation_flag, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    rid,
                    1,
                    import_id,
                    row.get("source") or "Synthetic",
                    row.get("platform") or "test",
                    rid,
                    rid,
                    "",
                    "",
                    "",
                    row.get("context") or "synthetic",
                    feedback,
                    norm,
                    digest,
                    "en",
                    0,
                    now,
                ),
            )
            # Default denied until explicit approve below
            conn.execute(
                "INSERT INTO approvals(record_id, revision, sanitised_text_digest, approval_scope, "
                "status, reason, reviewer, created_at, revoked_at) "
                "VALUES(?,?,?,?,?,?,?,?,?)",
                (rid, 1, digest, "private_analysis", "denied", "default_no_inference", "system", now, None),
            )
            accepted += 1
        conn.execute(
            "UPDATE imports SET input_count=?, accepted_count=? WHERE import_id=?",
            (len(ids), accepted, import_id),
        )
        conn.commit()
    finally:
        conn.close()
    return approve_records(
        db_path,
        record_ids=ids,
        candidates_only=False,
        actor=actor,
        reason="synthetic_fixture_approval",
    )


def approve_golden_set(
    db_path: str,
    csv_path: str | Path,
    *,
    actor: str = "phase6_golden",
) -> ApprovalResult:
    """Approve golden-set IDs for evaluation inference (separate approval scope)."""
    from researcher.golden_eval import golden_record_ids

    ids = golden_record_ids(csv_path)
    return approve_records(
        db_path,
        record_ids=ids,
        candidates_only=False,
        actor=actor,
        reason="golden_evaluation_scope",
        approval_scope="golden_evaluation",
    )


def revoke_approval(db_path: str, record_id: str, *, actor: str = "researcher", reason: str = "revoked") -> bool:
    now = _utc_now()
    conn = connect(db_path)
    try:
        row = _active_approval(conn, record_id, 1)
        if not row or row["status"] != "approved":
            # try any revision
            row = fetchone(
                conn,
                "SELECT * FROM approvals WHERE record_id=? AND approval_scope='private_analysis' "
                "AND revoked_at IS NULL AND status='approved' ORDER BY revision DESC LIMIT 1",
                (record_id,),
            )
        if not row:
            return False
        conn.execute("UPDATE approvals SET revoked_at=?, status='revoked' WHERE approval_id=?", (now, row["approval_id"]))
        conn.execute(
            "INSERT INTO approval_events(record_id, revision, action, sanitised_text_digest, actor, reason, created_at) "
            "VALUES(?,?,?,?,?,?,?)",
            (row["record_id"], row["revision"], "revoke", row["sanitised_text_digest"], actor, reason, now),
        )
        conn.commit()
        return True
    finally:
        conn.close()


def list_eligible(db_path: str, approval_scope: str = "private_analysis") -> list[dict]:
    conn = connect(db_path)
    try:
        rows = fetchall(
            conn,
            """
            SELECT r.record_id, r.revision, r.text_raw, r.text_version, a.sanitised_text_digest, a.status
            FROM records r
            JOIN approvals a ON a.record_id=r.record_id AND a.revision=r.revision
             AND a.approval_scope=? AND a.revoked_at IS NULL AND a.status='approved'
            ORDER BY r.record_id
            """,
            (approval_scope,),
        )
        out = []
        for row in rows:
            sanitised = sanitise_for_inference(row["text_raw"])
            digest = digest_text(sanitised)
            if digest != row["sanitised_text_digest"]:
                # Text changed — approval invalid
                continue
            if _privacy_hold(conn, row["record_id"], row["revision"], sanitised):
                continue
            out.append(
                {
                    "record_id": row["record_id"],
                    "revision": row["revision"],
                    "text_digest": digest,
                    "sanitised_text": sanitised,
                }
            )
        return out
    finally:
        conn.close()


def approval_counts(db_path: str) -> dict[str, int]:
    conn = connect(db_path)
    try:
        return {
            "approved": count(
                conn,
                "SELECT COUNT(*) FROM approvals WHERE status='approved' AND revoked_at IS NULL "
                "AND approval_scope='private_analysis'",
            ),
            "denied": count(
                conn,
                "SELECT COUNT(*) FROM approvals WHERE status='denied' AND revoked_at IS NULL "
                "AND approval_scope='private_analysis'",
            ),
            "records": count(conn, "SELECT COUNT(*) FROM records"),
            "candidates": count(
                conn,
                "SELECT COUNT(*) FROM dispositions WHERE rules_version='historical_v1' AND decision='candidate'",
            ),
            "privacy_holds": count(
                conn,
                "SELECT COUNT(DISTINCT record_id) FROM privacy_flags WHERE severity='hold'",
            ),
        }
    finally:
        conn.close()
