"""Reconcile historical processing_log.csv decisions onto imported records."""

from __future__ import annotations

import csv
import hashlib
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from researcher import HISTORICAL_RULES
from researcher.clean import classify_historical_status, historical_duplicate_of
from researcher.db import connect, count, fetchall


@dataclass
class ReconcileStats:
    total: int = 0
    duplicates: int = 0
    low_signal: int = 0
    outside_screen: int = 0
    candidates: int = 0
    unknown: int = 0
    unmatched_raw: int = 0
    unmatched_log: int = 0
    parent_posts: int = 0
    coded: int = 0
    notes: list[str] = field(default_factory=list)
    recon_id: str | None = None
    by_source: dict[str, int] = field(default_factory=dict)


def _utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _fingerprint(path: Path) -> str:
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


def reconcile_log(
    db_path: str | Path,
    log_path: str | Path,
    *,
    replace_historical: bool = True,
) -> ReconcileStats:
    db_path = Path(db_path)
    log_path = Path(log_path)
    if not log_path.exists():
        raise FileNotFoundError(f"Log not found: {log_path}")

    stats = ReconcileStats()
    now = _utc_now()
    recon_id = str(uuid.uuid4())
    stats.recon_id = recon_id

    with log_path.open("r", encoding="utf-8-sig", newline="") as f:
        log_rows = list(csv.DictReader(f))

    conn = connect(db_path)
    try:
        raw_ids = {
            row["record_id"]
            for row in fetchall(conn, "SELECT record_id FROM records")
        }
        revisions = {
            row["record_id"]: row["revision"]
            for row in fetchall(
                conn,
                "SELECT record_id, MAX(revision) AS revision FROM records GROUP BY record_id",
            )
        }
        origins = {
            row["record_id"]: row["origin"]
            for row in fetchall(conn, "SELECT record_id, origin FROM records")
        }

        log_ids = set()
        if replace_historical:
            conn.execute(
                "DELETE FROM dispositions WHERE rules_version=?",
                (HISTORICAL_RULES,),
            )

        for row in log_rows:
            record_id = (row.get("record_id") or "").strip()
            initial = (row.get("initial_screen") or "").strip()
            review = (row.get("review_status") or "").strip()
            if not record_id:
                continue
            log_ids.add(record_id)
            decision = classify_historical_status(initial)
            dup_of = historical_duplicate_of(initial)

            if record_id not in raw_ids:
                stats.unmatched_log += 1
                continue

            revision = revisions[record_id]
            reason = initial
            if review:
                reason = f"{initial}|review={review}"

            conn.execute(
                "INSERT INTO dispositions(record_id, revision, stage, decision, reason, "
                "duplicate_of, rules_version, actor, created_at) "
                "VALUES(?,?,?,?,?,?,?,?,?)",
                (
                    record_id,
                    revision,
                    "reconcile",
                    decision,
                    reason,
                    dup_of,
                    HISTORICAL_RULES,
                    "processing_log",
                    now,
                ),
            )

            stats.total += 1
            stats.by_source[origins.get(record_id) or "unknown"] = (
                stats.by_source.get(origins.get(record_id) or "unknown", 0) + 1
            )
            if decision == "duplicate":
                stats.duplicates += 1
            elif decision == "low_signal":
                stats.low_signal += 1
            elif decision == "outside_screen":
                stats.outside_screen += 1
            elif decision == "candidate":
                stats.candidates += 1
            else:
                stats.unknown += 1

            if review == "Coded":
                stats.coded += 1

        stats.unmatched_raw = len(raw_ids - log_ids)
        stats.parent_posts = count(
            conn,
            "SELECT COUNT(*) FROM records WHERE record_id LIKE 'P%'",
        )

        expected_sum = (
            stats.duplicates
            + stats.low_signal
            + stats.outside_screen
            + stats.candidates
            + stats.unknown
        )
        if stats.total != expected_sum:
            stats.notes.append(
                f"internal_tally_mismatch total={stats.total} parts={expected_sum}"
            )
        if stats.unmatched_raw or stats.unmatched_log:
            stats.notes.append(
                f"join_gaps unmatched_raw={stats.unmatched_raw} unmatched_log={stats.unmatched_log}"
            )
        if stats.parent_posts != 23:
            stats.notes.append(
                f"parent_posts_observed={stats.parent_posts} (historical reference was 23)"
            )

        # Compare fresh vs historical if both present
        fresh = {
            row["decision"]: row["n"]
            for row in fetchall(
                conn,
                "SELECT decision, COUNT(*) AS n FROM dispositions "
                "WHERE rules_version='fresh_v1' AND stage='screen' GROUP BY decision",
            )
        }
        if fresh:
            stats.notes.append(
                "fresh_v1_counts="
                + ",".join(f"{k}:{v}" for k, v in sorted(fresh.items()))
            )
            for key, hist in (
                ("duplicate", stats.duplicates),
                ("low_signal", stats.low_signal),
                ("outside_screen", stats.outside_screen),
                ("candidate", stats.candidates),
            ):
                fv = int(fresh.get(key, 0))
                if fv != hist:
                    stats.notes.append(f"diff_{key}_fresh={fv}_historical={hist}")

        notes = "; ".join(stats.notes) if stats.notes else "ok"
        conn.execute(
            "INSERT INTO reconciliation_runs(recon_id, log_path, log_fingerprint, created_at, "
            "total, duplicates, low_signal, outside_screen, candidates, unmatched_raw, "
            "unmatched_log, parent_posts, notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                recon_id,
                str(log_path),
                _fingerprint(log_path),
                now,
                stats.total,
                stats.duplicates,
                stats.low_signal,
                stats.outside_screen,
                stats.candidates,
                stats.unmatched_raw,
                stats.unmatched_log,
                stats.parent_posts,
                notes,
            ),
        )
        conn.commit()
        return stats
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
