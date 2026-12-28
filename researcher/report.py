"""Generate DATA_QUALITY_REPORT.md from runs.sqlite without printing private text."""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from researcher import FRESH_RULES, HISTORICAL_RULES
from researcher.db import connect, count, fetchall, fetchone


def generate_quality_report(db_path: str | Path, out_path: str | Path) -> Path:
    db_path = Path(db_path)
    out_path = Path(out_path)
    conn = connect(db_path)
    try:
        total = count(conn, "SELECT COUNT(*) FROM records")
        imports = count(conn, "SELECT COUNT(*) FROM imports WHERE dry_run=0")
        quarantined = count(conn, "SELECT COUNT(*) FROM quarantine")
        by_source = fetchall(
            conn,
            "SELECT origin AS source, COUNT(*) AS n FROM records GROUP BY origin ORDER BY n DESC",
        )
        missing_platform = count(
            conn,
            "SELECT COUNT(*) FROM records WHERE platform IS NULL OR TRIM(platform)=''",
        )
        missing_date = count(
            conn,
            "SELECT COUNT(*) FROM records WHERE published_date IS NULL OR TRIM(published_date)=''",
        )
        truncation = count(conn, "SELECT COUNT(*) FROM records WHERE truncation_flag=1")
        privacy = fetchall(
            conn,
            "SELECT flag_type, severity, COUNT(*) AS n FROM privacy_flags "
            "GROUP BY flag_type, severity ORDER BY n DESC",
        )
        privacy_holds = count(
            conn,
            "SELECT COUNT(DISTINCT record_id) FROM privacy_flags WHERE severity='hold'",
        )
        hist = {
            row["decision"]: row["n"]
            for row in fetchall(
                conn,
                "SELECT decision, COUNT(*) AS n FROM dispositions "
                "WHERE rules_version=? AND stage='reconcile' GROUP BY decision",
                (HISTORICAL_RULES,),
            )
        }
        fresh = {
            row["decision"]: row["n"]
            for row in fetchall(
                conn,
                "SELECT decision, COUNT(*) AS n FROM dispositions "
                "WHERE rules_version=? AND stage='screen' GROUP BY decision",
                (FRESH_RULES,),
            )
        }
        near_dups = count(conn, "SELECT COUNT(*) FROM near_duplicates")
        parent_posts = count(conn, "SELECT COUNT(*) FROM records WHERE record_id LIKE 'P%'")
        denied = count(
            conn,
            "SELECT COUNT(*) FROM approvals WHERE status='denied' AND revoked_at IS NULL",
        )
        recon = fetchone(
            conn,
            "SELECT * FROM reconciliation_runs ORDER BY created_at DESC LIMIT 1",
        )
        quarantine_reasons = fetchall(
            conn,
            "SELECT reason, COUNT(*) AS n FROM quarantine GROUP BY reason ORDER BY n DESC",
        )

        hist_dup = int(hist.get("duplicate", 0))
        hist_low = int(hist.get("low_signal", 0))
        hist_out = int(hist.get("outside_screen", 0))
        hist_cand = int(hist.get("candidate", 0))
        hist_sum = hist_dup + hist_low + hist_out + hist_cand
        cleaned = total - hist_dup - hist_low if total else 0
        retention = (cleaned / total * 100) if total else 0.0
        cand_rate = (hist_cand / cleaned * 100) if cleaned else 0.0

        ref = {
            "total": 8769,
            "duplicates": 2585,
            "low_signal": 1024,
            "cleaned": 5160,
            "outside": 4237,
            "candidates": 923,
            "coded": 74,
        }

        lines: list[str] = []
        lines.append("# Data Quality Report • Google Pay Discovery Engine")
        lines.append("")
        lines.append(f"**Generated:** {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}")
        lines.append(f"**Database:** `{db_path.as_posix()}`")
        lines.append("**Scope:** Local processing only. No external API calls. No private feedback text included.")
        lines.append("")
        lines.append("## Source-wise distribution")
        lines.append("")
        lines.append("| Source | Records |")
        lines.append("|---|---:|")
        for row in by_source:
            lines.append(f"| {row['source']} | {row['n']:,} |")
        lines.append(f"| **Total imported** | **{total:,}** |")
        lines.append("")
        lines.append(f"- Successful import batches: {imports}")
        lines.append(f"- Quarantined rows: {quarantined}")
        lines.append(f"- Reddit parent posts (`P*`): {parent_posts}")
        lines.append("")
        lines.append("## Missing values")
        lines.append("")
        lines.append(f"- Missing platform: {missing_platform:,}")
        lines.append(f"- Missing publication date: {missing_date:,}")
        lines.append(f"- Truncation flags: {truncation:,}")
        lines.append("")
        lines.append("## Duplicate and screening statistics")
        lines.append("")
        lines.append("### Historical reconciliation (`historical_v1` from processing_log.csv)")
        lines.append("")
        lines.append("| Disposition | Count |")
        lines.append("|---|---:|")
        lines.append(f"| Exact duplicates | {hist_dup:,} |")
        lines.append(f"| Low-information / promotional | {hist_low:,} |")
        lines.append(f"| Outside keyword screen | {hist_out:,} |")
        lines.append(f"| Potentially relevant candidates | {hist_cand:,} |")
        lines.append(f"| Sum of dispositions | {hist_sum:,} |")
        lines.append(f"| Cleaned (total − duplicates − low-signal) | {cleaned:,} |")
        lines.append("")
        lines.append(
            f"- Cleaning retention rate: **{retention:.2f}%** "
            f"({cleaned:,} kept after duplicate/low-signal removal / {total:,})"
        )
        lines.append(
            f"- Candidate relevance rate (of cleaned): **{cand_rate:.2f}%** "
            f"({hist_cand:,} / {cleaned:,})"
        )
        lines.append("")
        lines.append("### Fresh rules (`fresh_v1` re-run on current archive text)")
        lines.append("")
        lines.append("| Disposition | Count |")
        lines.append("|---|---:|")
        for key in ("duplicate", "low_signal", "outside_screen", "candidate"):
            lines.append(f"| {key} | {int(fresh.get(key, 0)):,} |")
        lines.append(f"| Near-duplicate pairs flagged for review | {near_dups:,} |")
        lines.append("")
        lines.append(
            "Note: DATA_NOTES.md states earlier screening ran **before** masking. "
            "Fresh totals may therefore differ from historical totals. Differences are documented, not forced."
        )
        lines.append("")
        lines.append("## Privacy flags")
        lines.append("")
        lines.append(f"- Distinct records with hold severity: {privacy_holds:,}")
        lines.append("")
        lines.append("| Flag | Severity | Count |")
        lines.append("|---|---|---:|")
        for row in privacy:
            lines.append(f"| {row['flag_type']} | {row['severity']} | {row['n']:,} |")
        if not privacy:
            lines.append("| (none) | — | 0 |")
        lines.append("")
        lines.append("## Exclusion / quarantine reasons")
        lines.append("")
        if quarantine_reasons:
            lines.append("| Reason | Count |")
            lines.append("|---|---:|")
            for row in quarantine_reasons:
                lines.append(f"| {row['reason']} | {row['n']:,} |")
        else:
            lines.append("No rows quarantined during import.")
        lines.append("")
        lines.append("## Reconciliation results")
        lines.append("")
        if recon:
            lines.append(f"- Run ID: `{recon['recon_id']}`")
            lines.append(f"- Timestamp: {recon['created_at']}")
            lines.append(
                f"- Totals: total={recon['total']}, duplicates={recon['duplicates']}, "
                f"low_signal={recon['low_signal']}, outside={recon['outside_screen']}, "
                f"candidates={recon['candidates']}"
            )
            lines.append(
                f"- Join gaps: unmatched_raw={recon['unmatched_raw']}, "
                f"unmatched_log={recon['unmatched_log']}"
            )
            lines.append(f"- Parent posts: {recon['parent_posts']}")
            lines.append(f"- Notes: {recon['notes']}")
        else:
            lines.append("No reconciliation run found.")
        lines.append("")
        lines.append("### Comparison to historical reference (not used as processing input)")
        lines.append("")
        lines.append("| Metric | Reference | Observed historical | Delta |")
        lines.append("|---|---:|---:|---:|")
        comparisons = [
            ("Total", ref["total"], total),
            ("Duplicates", ref["duplicates"], hist_dup),
            ("Low-signal/promo", ref["low_signal"], hist_low),
            ("Cleaned", ref["cleaned"], cleaned),
            ("Outside screen", ref["outside"], hist_out),
            ("Candidates", ref["candidates"], hist_cand),
        ]
        for label, reference, observed in comparisons:
            lines.append(f"| {label} | {reference:,} | {observed:,} | {observed - reference:,} |")
        lines.append("")
        lines.append(f"- Approvals defaulting to denied (no inference): {denied:,}")
        lines.append("")
        lines.append("## Data quality risks")
        lines.append("")
        lines.append("1. Public sources over-represent complaints; quiet settlements leave little trace.")
        lines.append("2. Masking after the original screen can change fresh duplicate/keyword matches.")
        lines.append("3. Privacy heuristics are incomplete; hold flags still need human review.")
        lines.append("4. Missing dates prevent timing claims for many records.")
        lines.append("5. Near-duplicate detection is approximate and may flag independent stories.")
        lines.append("6. Keyword candidates are not adjudicated relevance labels.")
        lines.append("")
        lines.append("## Recommendations")
        lines.append("")
        lines.append("1. Use `historical_v1` dispositions for archival funnel reporting.")
        lines.append("2. Review privacy-hold and near-duplicate queues before any inference approval.")
        lines.append("3. Keep all approvals denied until an explicit Phase 4 approval step.")
        lines.append("4. Include rejected samples from `export-review` in false-negative audits.")
        lines.append("5. Do not treat candidate share as Google Pay's seven-day settlement rate.")
        lines.append("6. Proceed to Phase 3 (AI contract) only after this report is accepted.")
        lines.append("")

        out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
        return out_path
    finally:
        conn.close()
