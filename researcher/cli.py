"""CLI for local research ingestion. Default DB: private/runs.sqlite."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from researcher import DEFAULT_DB, FRESH_RULES, HISTORICAL_RULES, __version__
from researcher.approval_manager import approve_golden_set, approve_records, approve_synthetic_fixture
from researcher.golden_eval import write_evaluation_report
from researcher.label_server import serve as label_serve
from researcher.batch_runner import (
    cancel_run,
    pause_run,
    plan,
    resume_run,
    retry_failed_run,
    start_run,
)
from researcher.db import init_db
from researcher.export_review import export_review
from researcher.import_csv import ImportStats, import_csv, parse_mapping_arg
from researcher.queue import latest_run_id
from researcher.reconcile import reconcile_log
from researcher.publish import publish_insights
from researcher.report import generate_quality_report
from researcher.run_monitor import export_processing_log, status_dashboard

ROOT = Path(__file__).resolve().parents[1]
SYNTHETIC_FIXTURE = ROOT / "researcher" / "tests" / "fixtures" / "synthetic_batch.csv"


def _resolve(path: str | Path) -> Path:
    p = Path(path)
    if not p.is_absolute():
        p = ROOT / p
    return p


def _print_import_stats(stats: ImportStats, *, dry_run: bool) -> None:
    payload = {
        "dry_run": dry_run,
        "skipped_existing": stats.skipped_existing,
        "import_id": stats.import_id,
        "input_count": stats.input_count,
        "accepted": stats.accepted,
        "quarantined": stats.quarantined,
        "fresh_duplicates": stats.duplicates,
        "fresh_low_signal": stats.low_signal,
        "fresh_outside_screen": stats.outside_screen,
        "fresh_candidates": stats.candidates,
        "privacy_holds": stats.privacy_holds,
        "near_duplicate_pairs": stats.near_duplicate_pairs,
        "quarantine_reasons": stats.reasons,
        "masked_preview": stats.preview,
        "rules_version": FRESH_RULES,
    }
    print(json.dumps(payload, indent=2))


def cmd_init(args: argparse.Namespace) -> int:
    path = _resolve(args.db)
    init_db(path)
    print(json.dumps({"ok": True, "db": str(path), "version": __version__}))
    return 0


def cmd_import(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    if not Path(db).exists():
        init_db(db)
    mapping = parse_mapping_arg(args.map)
    inputs = args.input if isinstance(args.input, list) else [args.input]
    code = 0
    for raw in inputs:
        path = _resolve(raw)
        try:
            stats = import_csv(
                db,
                path,
                mapping=mapping,
                dry_run=args.dry_run,
            )
            _print_import_stats(stats, dry_run=args.dry_run)
        except Exception as exc:  # noqa: BLE001 - CLI boundary
            print(json.dumps({"ok": False, "input": str(path), "error": str(exc)}))
            code = 1
    return code


def cmd_reconcile(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    log_path = _resolve(args.log)
    stats = reconcile_log(db, log_path)
    identity = (
        stats.duplicates
        + stats.low_signal
        + stats.outside_screen
        + stats.candidates
        + stats.unknown
    )
    print(
        json.dumps(
            {
                "ok": True,
                "recon_id": stats.recon_id,
                "rules_version": HISTORICAL_RULES,
                "total": stats.total,
                "duplicates": stats.duplicates,
                "low_signal": stats.low_signal,
                "outside_screen": stats.outside_screen,
                "candidates": stats.candidates,
                "unknown": stats.unknown,
                "parts_sum": identity,
                "unmatched_raw": stats.unmatched_raw,
                "unmatched_log": stats.unmatched_log,
                "parent_posts": stats.parent_posts,
                "coded_review_status": stats.coded,
                "by_source": stats.by_source,
                "notes": stats.notes,
                "funnel_identity": (
                    f"{stats.total} = {stats.duplicates} + {stats.low_signal} + "
                    f"{stats.outside_screen} + {stats.candidates}"
                    if stats.unknown == 0
                    else "contains_unknown"
                ),
            },
            indent=2,
        )
    )
    return 0


def cmd_export_review(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    out = _resolve(args.out)
    result = export_review(
        db,
        out,
        include_rejected_sample=args.rejected_sample,
        prefer_historical=not args.fresh,
    )
    print(
        json.dumps(
            {
                "ok": True,
                "out": str(out),
                "written": result["written"],
                "candidates": result["candidates"],
                "rejected_sample": result["rejected_sample"],
                "note": "Feedback text redacted in export; file is local/private only.",
            },
            indent=2,
        )
    )
    return 0


def cmd_report(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    out = _resolve(args.out)
    path = generate_quality_report(db, out)
    print(json.dumps({"ok": True, "out": str(path)}))
    return 0


def cmd_approve(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    init_db(db)
    if args.fixture == "synthetic":
        result = approve_synthetic_fixture(db, SYNTHETIC_FIXTURE, actor=args.actor)
    else:
        ids = args.record_id or None
        result = approve_records(
            db,
            record_ids=ids,
            limit=args.limit,
            actor=args.actor,
            candidates_only=not args.include_non_candidates,
        )
    print(
        json.dumps(
            {
                "ok": True,
                "approved": result.approved,
                "held": result.held,
                "skipped": result.skipped,
                "denied": result.denied,
                "note": "Approvals are explicit and local. Live inference still requires --live later.",
            },
            indent=2,
        )
    )
    return 0


def cmd_plan(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    init_db(db)
    payload = plan(db)
    payload["dry_run"] = True
    print(json.dumps(payload, indent=2))
    return 0


def cmd_run(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    init_db(db)
    # Default is mock. --live is explicit and mutually exclusive with mock.
    live = bool(args.live)
    mock = not live
    out = start_run(
        db,
        mock=mock,
        live=live,
        limit=args.limit,
        batch_size=args.batch_size,
        fixture_label=args.fixture,
        scenario=args.scenario,
        record_ids=args.record_id,
        approval_scope=args.approval_scope,
    )
    print(json.dumps(out, indent=2, default=str))
    return 0 if out.get("ok") else 1


def cmd_status(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    init_db(db)
    rid = args.run_id or latest_run_id(db)
    print(json.dumps(status_dashboard(db, rid), indent=2, default=str))
    return 0


def cmd_pause(args: argparse.Namespace) -> int:
    print(json.dumps(pause_run(_resolve(args.db), args.run_id), indent=2))
    return 0


def cmd_resume(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    # resume always mock-safe; live resume still blocked by quota checks inside process_run
    out = resume_run(db, args.run_id)
    print(json.dumps(out, indent=2, default=str))
    return 0 if out.get("ok") else 1


def cmd_cancel(args: argparse.Namespace) -> int:
    print(json.dumps(cancel_run(_resolve(args.db), args.run_id), indent=2))
    return 0


def cmd_retry_failed(args: argparse.Namespace) -> int:
    out = retry_failed_run(_resolve(args.db), args.run_id)
    print(json.dumps(out, indent=2, default=str))
    return 0 if out.get("ok") else 1


def cmd_publish_insights(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    evidence = _resolve(args.evidence) if args.evidence else None
    out_json = _resolve(args.out_json)
    out_report = _resolve(args.out_report) if args.out_report else None
    try:
        result = publish_insights(db, evidence, out_json, out_report)
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"ok": False, "error": str(exc)}))
        return 1
    print(
        json.dumps(
            {
                "ok": True,
                "out_json": result["out_json"],
                "out_report": result["out_report"],
                "meta": result["meta"],
                "note": "Published aggregates only; no raw private feedback.",
            },
            indent=2,
        )
    )
    return 0


def cmd_approve_golden(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    init_db(db)
    csv_path = _resolve(args.csv)
    result = approve_golden_set(db, csv_path, actor=args.actor)
    print(
        json.dumps(
            {
                "ok": True,
                "scope": "golden_evaluation",
                "approved": result.approved,
                "held": result.held,
                "skipped": result.skipped,
                "csv": str(csv_path),
            },
            indent=2,
        )
    )
    return 0


def cmd_label_serve(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    label_serve(str(db), host=args.host, port=args.port)
    return 0


def cmd_eval_report(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    out = _resolve(args.out)
    init_db(db)
    path = write_evaluation_report(db, out, _resolve(args.csv) if args.csv else None)
    print(json.dumps({"ok": True, "out": str(path)}))
    return 0


def cmd_export_results(args: argparse.Namespace) -> int:
    db = _resolve(args.db)
    rid = args.run_id or latest_run_id(db)
    if not rid:
        print(json.dumps({"ok": False, "error": "no_run"}))
        return 1
    path = export_processing_log(db, rid, _resolve(args.out))
    print(json.dumps({"ok": True, "run_id": rid, "out": str(path), "note": "No feedback text exported."}))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m researcher.cli",
        description=(
            "Local discovery-engine research CLI. "
            f"Default database: {DEFAULT_DB}. "
            "Never prints raw feedback. Never calls external APIs."
        ),
    )
    parent = argparse.ArgumentParser(add_help=False)
    parent.add_argument(
        "--db",
        default=DEFAULT_DB,
        help=f"Path to runs SQLite database (default: {DEFAULT_DB})",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_init = sub.add_parser(
        "init",
        parents=[parent],
        help="Create private/runs.sqlite and apply migrations",
    )
    p_init.set_defaults(func=cmd_init)

    p_import = sub.add_parser("import", parents=[parent], help="Import one or more CSV files")
    p_import.add_argument(
        "--input",
        action="append",
        required=True,
        help="CSV path (repeat for multiple files)",
    )
    p_import.add_argument(
        "--map",
        default=None,
        help="Optional mapping canonical=header,...",
    )
    p_import.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate and summarise without writing records",
    )
    p_import.set_defaults(func=cmd_import)

    p_rec = sub.add_parser(
        "reconcile",
        parents=[parent],
        help="Join processing_log.csv decisions onto imported records",
    )
    p_rec.add_argument(
        "--log",
        default="private/processing_log.csv",
        help="Path to processing_log.csv",
    )
    p_rec.set_defaults(func=cmd_reconcile)

    p_exp = sub.add_parser(
        "export-review",
        parents=[parent],
        help="Export candidate manifest + rejected sample for local review",
    )
    p_exp.add_argument("--out", default="private/review.csv")
    p_exp.add_argument("--rejected-sample", type=int, default=50)
    p_exp.add_argument(
        "--fresh",
        action="store_true",
        help="Use fresh_v1 dispositions instead of historical_v1",
    )
    p_exp.set_defaults(func=cmd_export_review)

    p_rep = sub.add_parser("report", parents=[parent], help="Write DATA_QUALITY_REPORT.md")
    p_rep.add_argument("--out", default="DATA_QUALITY_REPORT.md")
    p_rep.set_defaults(func=cmd_report)

    p_ap = sub.add_parser("approve", parents=[parent], help="Explicitly approve sanitised records")
    p_ap.add_argument("--fixture", choices=["synthetic"], default=None)
    p_ap.add_argument("--record-id", action="append", default=None)
    p_ap.add_argument("--limit", type=int, default=None)
    p_ap.add_argument("--actor", default="researcher")
    p_ap.add_argument("--include-non-candidates", action="store_true")
    p_ap.set_defaults(func=cmd_approve)

    p_plan = sub.add_parser("plan", parents=[parent], help="Dry-run processing estimator")
    p_plan.add_argument("--dry-run", action="store_true", default=True)
    p_plan.set_defaults(func=cmd_plan)

    p_run = sub.add_parser("run", parents=[parent], help="Run batch analysis (mock by default)")
    p_run.add_argument("--mock", action="store_true", help="Force mock mode (default when --live is absent)")
    p_run.add_argument("--live", action="store_true", help="Explicit live mode (blocked unless verified)")
    p_run.add_argument("--fixture", default="synthetic")
    p_run.add_argument("--limit", type=int, default=10)
    p_run.add_argument("--batch-size", type=int, default=1)
    p_run.add_argument("--scenario", default="ok", help="Mock scenario: ok|quota|malformed|invented_quote|timeout")
    p_run.add_argument("--record-id", action="append", default=None, help="Limit to record ID (repeatable)")
    p_run.add_argument(
        "--approval-scope",
        default="private_analysis",
        help="Approval scope filter (e.g. golden_evaluation)",
    )
    p_run.set_defaults(func=cmd_run)

    p_golden = sub.add_parser(
        "approve-golden",
        parents=[parent],
        help="Approve golden-set IDs under golden_evaluation scope",
    )
    p_golden.add_argument("--csv", default="private/golden_set.csv")
    p_golden.add_argument("--actor", default="phase6_golden")
    p_golden.set_defaults(func=cmd_approve_golden)

    p_label = sub.add_parser("label-serve", parents=[parent], help="Local blind labelling UI (127.0.0.1)")
    p_label.add_argument("--host", default="127.0.0.1")
    p_label.add_argument("--port", type=int, default=8765)
    p_label.set_defaults(func=cmd_label_serve)

    p_eval = sub.add_parser("eval-report", parents=[parent], help="Write EVALUATION_REPORT.md")
    p_eval.add_argument("--out", default="EVALUATION_REPORT.md")
    p_eval.add_argument("--csv", default=None, help="Golden CSV path (default private/golden_set.csv)")
    p_eval.set_defaults(func=cmd_eval_report)

    p_st = sub.add_parser("status", parents=[parent], help="Local processing dashboard")
    p_st.add_argument("--run-id", default=None)
    p_st.set_defaults(func=cmd_status)

    p_pause = sub.add_parser("pause", parents=[parent], help="Pause active run")
    p_pause.add_argument("--run-id", default=None)
    p_pause.set_defaults(func=cmd_pause)

    p_res = sub.add_parser("resume", parents=[parent], help="Resume paused run (mock-safe)")
    p_res.add_argument("--run-id", default=None)
    p_res.add_argument("--mock", action="store_true", default=True)
    p_res.set_defaults(func=cmd_resume)

    p_can = sub.add_parser("cancel", parents=[parent], help="Cancel run and skip pending jobs")
    p_can.add_argument("--run-id", default=None)
    p_can.set_defaults(func=cmd_cancel)

    p_retry = sub.add_parser("retry-failed", parents=[parent], help="Requeue failed jobs and continue")
    p_retry.add_argument("--run-id", default=None)
    p_retry.set_defaults(func=cmd_retry_failed)

    p_ins = sub.add_parser(
        "publish-insights",
        aliases=["insights"],
        parents=[parent],
        help="Publish Phase 5 insights.json and optional markdown report",
    )
    p_ins.add_argument(
        "--evidence",
        default="web/app/evidence.json",
        help="Historical public evidence snapshot (optional)",
    )
    p_ins.add_argument("--out-json", default="web/app/insights.json")
    p_ins.add_argument("--out-report", default=None, help="Markdown report path (e.g. INSIGHTS_REPORT.md)")
    p_ins.set_defaults(func=cmd_publish_insights)

    p_ex = sub.add_parser("export-results", parents=[parent], help="Export processing log without feedback text")
    p_ex.add_argument("--run-id", default=None)
    p_ex.add_argument("--out", default="private/processing_log_export.json")
    p_ex.set_defaults(func=cmd_export_results)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    sys.exit(main())
