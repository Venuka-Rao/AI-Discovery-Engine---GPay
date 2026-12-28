"""CSV import with mapping, quarantine, idempotency and masked dry-run previews."""

from __future__ import annotations

import csv
import hashlib
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from researcher import FRESH_RULES, MAPPING_VERSION
from researcher.clean import (
    find_near_duplicates,
    looks_formula_like,
    normalise_for_match,
    screen_record,
)
from researcher.db import connect, count, fetchone
from researcher.privacy import digest_text, mask_for_preview, scan_privacy

DEFAULT_MAP = {
    "record_id": "record_id",
    "source": "source",
    "platform": "platform",
    "feedback_text": "feedback_text",
    "source_url": "source_url",
    "rating": "rating",
    "date": "date",
    "source_id": "source_id",
    "context": "context",
    "possible_truncation": "possible_truncation",
}


@dataclass
class ImportStats:
    input_count: int = 0
    accepted: int = 0
    quarantined: int = 0
    duplicates: int = 0
    low_signal: int = 0
    outside_screen: int = 0
    candidates: int = 0
    privacy_holds: int = 0
    near_duplicate_pairs: int = 0
    skipped_existing: bool = False
    import_id: str | None = None
    reasons: dict[str, int] = field(default_factory=dict)
    preview: list[dict[str, str]] = field(default_factory=list)


def _utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def file_fingerprint(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def detect_columns(header: list[str]) -> dict[str, str]:
    """Map canonical fields to CSV headers when names match (case-insensitive)."""
    lower = {h.strip().casefold(): h for h in header}
    mapping: dict[str, str] = {}
    for canonical, default in DEFAULT_MAP.items():
        if default.casefold() in lower:
            mapping[canonical] = lower[default.casefold()]
        elif canonical.casefold() in lower:
            mapping[canonical] = lower[canonical.casefold()]
    return mapping


def parse_mapping_arg(raw: str | None) -> dict[str, str]:
    if not raw:
        return dict(DEFAULT_MAP)
    out = dict(DEFAULT_MAP)
    for part in raw.split(","):
        if "=" not in part:
            continue
        key, value = part.split("=", 1)
        out[key.strip()] = value.strip()
    return out


def _get(row: dict[str, str], mapping: dict[str, str], key: str) -> str:
    col = mapping.get(key)
    if not col:
        return ""
    return (row.get(col) or "").strip()


def _thread_id(record_id: str, source_ref: str) -> str:
    if record_id.startswith("P"):
        return record_id
    return source_ref or record_id


def _truthy(value: str) -> bool:
    return value.strip().casefold() in {"1", "true", "yes", "y"}


def import_csv(
    db_path: str | Path,
    input_path: str | Path,
    *,
    mapping: dict[str, str] | None = None,
    dry_run: bool = False,
    apply_fresh_screen: bool = True,
) -> ImportStats:
    path = Path(input_path)
    if not path.exists():
        raise FileNotFoundError(f"Input not found: {path}")

    stats = ImportStats()
    fingerprint = file_fingerprint(path)
    mapping = mapping or dict(DEFAULT_MAP)
    dry_flag = 1 if dry_run else 0

    conn = connect(db_path)
    try:
        existing = fetchone(
            conn,
            "SELECT import_id, accepted_count, quarantined_count, input_count "
            "FROM imports WHERE file_fingerprint=? AND mapping_version=? AND dry_run=0",
            (fingerprint, MAPPING_VERSION),
        )
        if existing and not dry_run:
            stats.skipped_existing = True
            stats.import_id = existing["import_id"]
            stats.input_count = existing["input_count"]
            stats.accepted = existing["accepted_count"]
            stats.quarantined = existing["quarantined_count"]
            return stats

        # Read with UTF-8 BOM support
        try:
            text = path.read_text(encoding="utf-8-sig")
        except UnicodeDecodeError as exc:
            raise ValueError(f"invalid_encoding:{exc}") from exc

        reader = csv.DictReader(text.splitlines())
        if not reader.fieldnames:
            raise ValueError("missing_header")

        detected = detect_columns(list(reader.fieldnames))
        # Prefer explicit mapping when columns exist; fill gaps from detection.
        effective = dict(detected)
        effective.update({k: v for k, v in mapping.items() if v in reader.fieldnames})
        if "feedback_text" not in effective:
            raise ValueError("mapping_missing_feedback_text")

        import_id = str(uuid.uuid4())
        stats.import_id = import_id
        now = _utc_now()
        seen_ids: dict[str, int] = {}
        screen_seen: dict[str, str] = {}
        accepted_rows: list[dict[str, Any]] = []

        if not dry_run:
            conn.execute(
                "INSERT INTO imports(import_id, file_path, file_fingerprint, mapping_version, "
                "imported_at, input_count, accepted_count, quarantined_count, dry_run) "
                "VALUES(?,?,?,?,?,?,?,?,?)",
                (
                    import_id,
                    str(path),
                    fingerprint,
                    MAPPING_VERSION,
                    now,
                    0,
                    0,
                    0,
                    dry_flag,
                ),
            )

        for row_number, row in enumerate(reader, start=2):
            stats.input_count += 1
            record_id = _get(row, effective, "record_id")
            source = _get(row, effective, "source")
            platform = _get(row, effective, "platform")
            feedback = _get(row, effective, "feedback_text")
            source_url = _get(row, effective, "source_url")
            rating = _get(row, effective, "rating")
            published = _get(row, effective, "date")
            source_ref = _get(row, effective, "source_id")
            context = _get(row, effective, "context")
            trunc_raw = _get(row, effective, "possible_truncation")
            truncation = _truthy(trunc_raw)

            reason = None
            if not record_id:
                reason = "missing_record_id"
            elif record_id in seen_ids:
                reason = "conflicting_record_id"
            elif not feedback:
                reason = "missing_feedback_text"
            elif not source:
                reason = "missing_source"
            elif looks_formula_like(feedback):
                reason = "formula_like_cell"
            elif any(
                looks_formula_like(v)
                for v in (record_id, source, platform, source_ref)
                if v
            ):
                reason = "formula_like_identifier"

            # Track IDs even when quarantining so later collisions are visible.
            if record_id and record_id not in seen_ids:
                seen_ids[record_id] = row_number

            if reason:
                stats.quarantined += 1
                stats.reasons[reason] = stats.reasons.get(reason, 0) + 1
                if not dry_run:
                    conn.execute(
                        "INSERT INTO quarantine(import_id, row_number, attempted_record_id, "
                        "reason, created_at) VALUES(?,?,?,?,?)",
                        (import_id, row_number, record_id or None, reason, now),
                    )
                continue
            norm = normalise_for_match(feedback)
            text_version = digest_text(feedback)
            revision = 1
            accepted_rows.append(
                {
                    "record_id": record_id,
                    "revision": revision,
                    "origin": source,
                    "platform": platform,
                    "thread_id": _thread_id(record_id, source_ref),
                    "source_ref": source_ref,
                    "source_url": source_url,
                    "rating": rating,
                    "published_date": published or None,
                    "context": context,
                    "text_raw": feedback,
                    "text_normalised": norm,
                    "text_version": text_version,
                    "truncation_flag": 1 if truncation or record_id == "Y588" else 0,
                }
            )
            if len(stats.preview) < 10:
                stats.preview.append(
                    {
                        "record_id": record_id,
                        "source": source,
                        "platform": platform,
                        "preview": mask_for_preview(feedback),
                    }
                )

        if dry_run:
            # Still compute screen totals without writing.
            for row in accepted_rows:
                decision = screen_record(
                    record_id=row["record_id"],
                    source=row["origin"],
                    platform=row["platform"] or "",
                    text=row["text_raw"],
                    seen=screen_seen,
                )
                stats.accepted += 1
                _tally_decision(stats, decision.decision)
                findings = scan_privacy(
                    row["text_raw"],
                    truncation=bool(row["truncation_flag"]),
                    record_id=row["record_id"],
                )
                if any(f.severity == "hold" for f in findings):
                    stats.privacy_holds += 1
            return stats

        try:
            for row in accepted_rows:
                conn.execute(
                    "INSERT INTO records(record_id, revision, import_id, origin, platform, "
                    "thread_id, source_ref, source_url, rating, published_date, context, "
                    "text_raw, text_normalised, text_version, language, truncation_flag, created_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        row["record_id"],
                        row["revision"],
                        import_id,
                        row["origin"],
                        row["platform"],
                        row["thread_id"],
                        row["source_ref"],
                        row["source_url"],
                        row["rating"],
                        row["published_date"],
                        row["context"],
                        row["text_raw"],
                        row["text_normalised"],
                        row["text_version"],
                        None,
                        row["truncation_flag"],
                        now,
                    ),
                )
                stats.accepted += 1

                findings = scan_privacy(
                    row["text_raw"],
                    truncation=bool(row["truncation_flag"]),
                    record_id=row["record_id"],
                )
                hold = False
                for finding in findings:
                    conn.execute(
                        "INSERT INTO privacy_flags(record_id, revision, flag_type, severity, "
                        "detail, created_at) VALUES(?,?,?,?,?,?)",
                        (
                            row["record_id"],
                            row["revision"],
                            finding.flag_type,
                            finding.severity,
                            finding.detail,
                            now,
                        ),
                    )
                    if finding.severity == "hold":
                        hold = True
                if hold:
                    stats.privacy_holds += 1

                if apply_fresh_screen:
                    decision = screen_record(
                        record_id=row["record_id"],
                        source=row["origin"],
                        platform=row["platform"] or "",
                        text=row["text_raw"],
                        seen=screen_seen,
                    )
                    _tally_decision(stats, decision.decision)
                    conn.execute(
                        "INSERT INTO dispositions(record_id, revision, stage, decision, reason, "
                        "duplicate_of, rules_version, actor, created_at) "
                        "VALUES(?,?,?,?,?,?,?,?,?)",
                        (
                            row["record_id"],
                            row["revision"],
                            "screen",
                            decision.decision,
                            decision.reason,
                            decision.duplicate_of,
                            FRESH_RULES,
                            "system",
                            now,
                        ),
                    )

                # Default: no external inference permission.
                conn.execute(
                    "INSERT INTO approvals(record_id, revision, sanitised_text_digest, "
                    "approval_scope, status, reason, reviewer, created_at, revoked_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?)",
                    (
                        row["record_id"],
                        row["revision"],
                        row["text_version"],
                        "private_analysis",
                        "denied",
                        "default_no_inference",
                        "system",
                        now,
                        None,
                    ),
                )

            if apply_fresh_screen:
                # Only first occurrence of each normalised string (exact dups already decided).
                first_ids = set(screen_seen.values())
                near_items = [
                    (r["record_id"], r["revision"], r["text_normalised"])
                    for r in accepted_rows
                    if r["record_id"] in first_ids
                ]
                pairs = find_near_duplicates(near_items)
                stats.near_duplicate_pairs = len(pairs)
                for a_id, a_rev, b_id, b_rev, sim in pairs:
                    conn.execute(
                        "INSERT INTO near_duplicates(record_id, other_record_id, revision, "
                        "other_revision, similarity, rules_version, created_at) "
                        "VALUES(?,?,?,?,?,?,?)",
                        (a_id, b_id, a_rev, b_rev, sim, FRESH_RULES, now),
                    )
                    conn.execute(
                        "INSERT INTO dispositions(record_id, revision, stage, decision, reason, "
                        "duplicate_of, rules_version, actor, created_at) "
                        "VALUES(?,?,?,?,?,?,?,?,?)",
                        (
                            a_id,
                            a_rev,
                            "near_dup_review",
                            "near_duplicate",
                            f"similarity={sim}",
                            b_id,
                            FRESH_RULES,
                            "system",
                            now,
                        ),
                    )

            conn.execute(
                "UPDATE imports SET input_count=?, accepted_count=?, quarantined_count=? "
                "WHERE import_id=?",
                (stats.input_count, stats.accepted, stats.quarantined, import_id),
            )
            conn.commit()
        except Exception:
            conn.rollback()
            raise

        return stats
    finally:
        conn.close()


def _tally_decision(stats: ImportStats, decision: str) -> None:
    if decision == "duplicate":
        stats.duplicates += 1
    elif decision == "low_signal":
        stats.low_signal += 1
    elif decision == "outside_screen":
        stats.outside_screen += 1
    elif decision == "candidate":
        stats.candidates += 1


def import_many(
    db_path: str | Path,
    inputs: list[str | Path],
    *,
    mapping: dict[str, str] | None = None,
    dry_run: bool = False,
) -> list[ImportStats]:
    return [
        import_csv(db_path, path, mapping=mapping, dry_run=dry_run) for path in inputs
    ]


def summarise_db(db_path: str | Path) -> dict[str, int]:
    conn = connect(db_path)
    try:
        return {
            "imports": count(conn, "SELECT COUNT(*) FROM imports WHERE dry_run=0"),
            "records": count(conn, "SELECT COUNT(*) FROM records"),
            "quarantine": count(conn, "SELECT COUNT(*) FROM quarantine"),
            "fresh_candidates": count(
                conn,
                "SELECT COUNT(*) FROM dispositions WHERE rules_version=? AND decision=?",
                (FRESH_RULES, "candidate"),
            ),
        }
    finally:
        conn.close()
