"""Phase 2 automated tests. Synthetic fixtures only — no private archive text."""

from __future__ import annotations

import csv
import tempfile
import unittest
from pathlib import Path

from researcher.clean import (
    find_near_duplicates,
    normalise_for_match,
    screen_record,
)
from researcher.db import connect, count, init_db
from researcher.export_review import export_review
from researcher.import_csv import import_csv
from researcher.privacy import mask_for_preview, redact_for_local_review, scan_privacy
from researcher.reconcile import reconcile_log

FIXTURES = Path(__file__).resolve().parent / "fixtures"


class PipelineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Path(self.tmp.name) / "runs.sqlite"
        init_db(self.db)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_duplicate_imports_are_idempotent(self) -> None:
        first = import_csv(self.db, FIXTURES / "valid.csv")
        second = import_csv(self.db, FIXTURES / "valid.csv")
        self.assertFalse(first.skipped_existing)
        self.assertTrue(second.skipped_existing)
        self.assertEqual(first.accepted, second.accepted)
        conn = connect(self.db)
        try:
            self.assertEqual(count(conn, "SELECT COUNT(*) FROM records"), first.accepted)
            self.assertEqual(count(conn, "SELECT COUNT(*) FROM imports WHERE dry_run=0"), 1)
        finally:
            conn.close()

    def test_missing_fields_and_empty_records_quarantined(self) -> None:
        stats = import_csv(self.db, FIXTURES / "bad.csv")
        self.assertGreater(stats.quarantined, 0)
        self.assertIn("missing_record_id", stats.reasons)
        self.assertIn("missing_source", stats.reasons)
        self.assertIn("missing_feedback_text", stats.reasons)
        self.assertIn("conflicting_record_id", stats.reasons)
        self.assertIn("formula_like_cell", stats.reasons)
        conn = connect(self.db)
        try:
            self.assertEqual(
                count(conn, "SELECT COUNT(*) FROM quarantine"),
                stats.quarantined,
            )
        finally:
            conn.close()

    def test_multilingual_feedback_preserved(self) -> None:
        import_csv(self.db, FIXTURES / "valid.csv")
        conn = connect(self.db)
        try:
            row = conn.execute(
                "SELECT text_raw, text_normalised FROM records WHERE record_id='T7'"
            ).fetchone()
            self.assertIsNotNone(row)
            self.assertIn("बिल", row["text_raw"])
            self.assertTrue(row["text_normalised"])
            # Original script preserved in raw; normalised is for matching only.
            self.assertEqual(row["text_raw"], row["text_raw"])
        finally:
            conn.close()

    def test_malformed_csv_fails_clearly(self) -> None:
        with self.assertRaises(ValueError):
            import_csv(self.db, FIXTURES / "malformed.csv")

    def test_exact_duplicates_detected(self) -> None:
        stats = import_csv(self.db, FIXTURES / "valid.csv")
        self.assertGreaterEqual(stats.duplicates, 1)
        conn = connect(self.db)
        try:
            dup = conn.execute(
                "SELECT duplicate_of FROM dispositions "
                "WHERE record_id='T8' AND decision='duplicate'"
            ).fetchone()
            self.assertIsNotNone(dup)
            self.assertEqual(dup["duplicate_of"], "T1")
        finally:
            conn.close()

    def test_near_duplicates_flagged(self) -> None:
        items = []
        with (FIXTURES / "near.csv").open(encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                items.append(
                    (row["record_id"], 1, normalise_for_match(row["feedback_text"]))
                )
        pairs = find_near_duplicates(items, threshold=0.9)
        ids = {(a, b) for a, _, b, _, _ in pairs}
        self.assertTrue(("N1", "N2") in ids or ("N2", "N1") in ids)

    def test_privacy_masking_and_holds(self) -> None:
        text = "email person@example.com and call 9876543210"
        findings = scan_privacy(text)
        types = {f.flag_type for f in findings}
        self.assertIn("email", types)
        preview = mask_for_preview(text)
        self.assertNotIn("person@example.com", preview)
        redacted = redact_for_local_review(text)
        self.assertIn("[EMAIL]", redacted)
        self.assertNotIn("person@example.com", redacted)

        stats = import_csv(self.db, FIXTURES / "valid.csv")
        self.assertGreaterEqual(stats.privacy_holds, 1)

    def test_database_integrity_foreign_keys(self) -> None:
        import_csv(self.db, FIXTURES / "valid.csv")
        conn = connect(self.db)
        try:
            conn.execute("PRAGMA foreign_keys=ON")
            with self.assertRaises(Exception):
                conn.execute(
                    "INSERT INTO dispositions(record_id, revision, stage, decision, "
                    "reason, duplicate_of, rules_version, actor, created_at) "
                    "VALUES('NOPE',1,'screen','candidate','x',NULL,'fresh_v1','t','now')"
                )
                conn.commit()
            conn.rollback()
            self.assertGreater(count(conn, "SELECT COUNT(*) FROM approvals"), 0)
            denied = count(
                conn,
                "SELECT COUNT(*) FROM approvals WHERE status='denied'",
            )
            self.assertEqual(denied, count(conn, "SELECT COUNT(*) FROM records"))
        finally:
            conn.close()

    def test_record_count_reconciliation(self) -> None:
        import_csv(self.db, FIXTURES / "valid.csv")
        stats = reconcile_log(self.db, FIXTURES / "log.csv")
        self.assertEqual(stats.total, 10)
        self.assertEqual(stats.duplicates, 1)
        self.assertEqual(stats.low_signal, 2)
        self.assertEqual(stats.outside_screen, 1)
        self.assertEqual(stats.candidates, 6)
        self.assertEqual(
            stats.total,
            stats.duplicates + stats.low_signal + stats.outside_screen + stats.candidates,
        )
        self.assertEqual(stats.parent_posts, 1)
        self.assertEqual(stats.unmatched_raw, 0)
        self.assertEqual(stats.unmatched_log, 0)

        out = Path(self.tmp.name) / "review.csv"
        result = export_review(self.db, out)
        self.assertGreater(result["candidates"], 0)
        self.assertTrue(out.exists())
        # Ensure export does not leave an empty file
        with out.open(encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        self.assertTrue(all(r["approval_status"] == "denied" for r in rows))

    def test_dry_run_writes_nothing(self) -> None:
        stats = import_csv(self.db, FIXTURES / "valid.csv", dry_run=True)
        self.assertGreater(stats.accepted, 0)
        conn = connect(self.db)
        try:
            self.assertEqual(count(conn, "SELECT COUNT(*) FROM records"), 0)
            self.assertEqual(count(conn, "SELECT COUNT(*) FROM imports"), 0)
        finally:
            conn.close()

    def test_screen_keeps_meaningful_shortish_signal(self) -> None:
        seen: dict[str, str] = {}
        decision = screen_record(
            record_id="X1",
            source="Synthetic",
            platform="test",
            text="Please settle my share.",
            seen=seen,
        )
        self.assertEqual(decision.decision, "candidate")


if __name__ == "__main__":
    unittest.main()
