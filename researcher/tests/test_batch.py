"""Phase 4A mock batch tests. Synthetic fixtures only — no private research text."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from researcher.approval_manager import approve_synthetic_fixture, list_eligible
from researcher.batch_runner import (
    call_worker,
    cancel_run,
    pause_run,
    plan,
    process_run,
    resume_run,
    start_run,
)
from researcher.cache import make_cache_key
from researcher.db import connect, count, init_db
from researcher.queue import claim_next_job, complete_job, get_run, job_counts, latest_run_id
from researcher.quota_manager import set_free_quota_verified, snapshot
from researcher.run_monitor import export_processing_log, status_dashboard

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "synthetic_batch.csv"


class BatchPipelineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = str(Path(self.tmp.name) / "runs.sqlite")
        init_db(self.db)
        approve_synthetic_fixture(self.db, FIXTURE)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_a_process_10(self) -> None:
        out = start_run(self.db, mock=True, limit=10, fixture_label="synthetic")
        self.assertTrue(out["ok"], out)
        jobs = job_counts(self.db, out["run_id"])
        self.assertEqual(jobs["total"], 10)
        self.assertEqual(jobs["completed"] + jobs["cached"], 10)

    def test_b_process_50(self) -> None:
        out = start_run(self.db, mock=True, limit=50, fixture_label="synthetic")
        self.assertTrue(out["ok"])
        self.assertEqual(job_counts(self.db, out["run_id"])["total"], 50)

    def test_c_process_100(self) -> None:
        out = start_run(self.db, mock=True, limit=100, fixture_label="synthetic")
        self.assertTrue(out["ok"])
        self.assertEqual(job_counts(self.db, out["run_id"])["total"], 100)
        self.assertEqual(
            job_counts(self.db, out["run_id"])["completed"]
            + job_counts(self.db, out["run_id"])["cached"],
            100,
        )

    def test_d_interrupt_and_resume(self) -> None:
        out = start_run(self.db, mock=True, limit=20, fixture_label="synthetic")
        rid = out["run_id"]
        # Simulate mid-run pause by resetting some completed jobs? Better: create run, process max_jobs
        # Re-init smaller path: pause after partial via process_run max_jobs
        init_db(self.db)
        approve_synthetic_fixture(self.db, FIXTURE)
        first = start_run(self.db, mock=True, limit=15, fixture_label="synthetic")
        rid = first["run_id"]
        pause_run(self.db, rid)
        self.assertEqual(get_run(self.db, rid)["status"], "paused")
        # Mark remaining pending if any were left — for completed run, requeue by new run
        # Force a partial run:
        init_db(self.db)
        approve_synthetic_fixture(self.db, FIXTURE)
        from researcher.batch_runner import enqueue_jobs, create_run
        from researcher.cache import settings_digest
        from researcher.approval_manager import list_eligible

        eligible = list_eligible(self.db)[:12]
        rid = create_run(
            self.db,
            mode="mock",
            prompt_version="2.0",
            schema_version="2.0",
            model="openai/gpt-oss-20b",
            settings_digest=settings_digest({}),
            fixture_label="synthetic",
            limit_n=12,
            batch_size=1,
            max_retries=3,
        )
        jobs = [
            {
                "record_id": e["record_id"],
                "revision": e["revision"],
                "cache_key": make_cache_key(
                    text_digest=e["text_digest"],
                    model="openai/gpt-oss-20b",
                    prompt_version="2.0",
                    schema_version="2.0",
                    settings={},
                ),
            }
            for e in eligible
        ]
        enqueue_jobs(self.db, rid, jobs)
        partial = process_run(self.db, rid, max_jobs=5)
        self.assertTrue(partial["ok"])
        pause_run(self.db, rid)
        resumed = resume_run(self.db, rid)
        self.assertTrue(resumed["ok"])
        final = job_counts(self.db, rid)
        self.assertEqual(final["completed"] + final["cached"] + final["skipped"], 12)

    def test_e_caching_on_repeat(self) -> None:
        first = start_run(self.db, mock=True, limit=10, fixture_label="synthetic")
        self.assertTrue(first["ok"])
        second = start_run(self.db, mock=True, limit=10, fixture_label="synthetic")
        self.assertTrue(second["ok"])
        self.assertGreaterEqual(second["cache_hits"], 10)
        self.assertEqual(second["provider_calls"], 0)

    def test_f_quota_exhaustion_simulation(self) -> None:
        # Live blocked when free quota unverified
        set_free_quota_verified(self.db, False)
        out = start_run(self.db, mock=False, live=True, limit=5)
        self.assertFalse(out["ok"])
        self.assertEqual(out.get("error"), "live_blocked")

    def test_g_http_429(self) -> None:
        init_db(self.db)
        approve_synthetic_fixture(self.db, FIXTURE)
        out = start_run(
            self.db, mock=True, limit=3, fixture_label="synthetic", scenario="quota"
        )
        self.assertTrue(out["ok"])
        # Run should pause with deferred jobs
        run = get_run(self.db, out["run_id"])
        self.assertIn(run["status"], {"paused", "completed", "running"})
        jobs = job_counts(self.db, out["run_id"])
        self.assertGreaterEqual(jobs.get("deferred", 0) + jobs.get("failed", 0) + jobs.get("pending", 0), 1)

    def test_h_malformed_response(self) -> None:
        out = start_run(
            self.db, mock=True, limit=2, fixture_label="synthetic", scenario="malformed"
        )
        self.assertTrue(out["ok"])
        jobs = job_counts(self.db, out["run_id"])
        self.assertGreaterEqual(jobs.get("failed", 0) + jobs.get("pending", 0), 1)

    def test_i_invalid_quotes(self) -> None:
        out = start_run(
            self.db,
            mock=True,
            limit=2,
            fixture_label="synthetic",
            scenario="invented_quote",
        )
        self.assertTrue(out["ok"])
        jobs = job_counts(self.db, out["run_id"])
        self.assertGreaterEqual(jobs.get("review", 0), 1)

    def test_j_privacy_sensitive_input(self) -> None:
        res = call_worker(
            {
                "text": "Pay me at person@example.com via UPI now please settle bill",
                "mode": "live",
                "scenario": "ok",
            }
        )
        self.assertFalse(res["ok"])
        self.assertEqual(res.get("error_code"), "privacy_hold")

    def test_k_crash_recovery_expired_lease(self) -> None:
        init_db(self.db)
        approve_synthetic_fixture(self.db, FIXTURE)
        from researcher.batch_runner import create_run, enqueue_jobs
        from researcher.cache import settings_digest

        eligible = list_eligible(self.db)[:3]
        rid = create_run(
            self.db,
            mode="mock",
            prompt_version="2.0",
            schema_version="2.0",
            model="openai/gpt-oss-20b",
            settings_digest=settings_digest({}),
            fixture_label="synthetic",
            limit_n=3,
            batch_size=1,
            max_retries=3,
        )
        enqueue_jobs(
            self.db,
            rid,
            [
                {
                    "record_id": e["record_id"],
                    "revision": 1,
                    "cache_key": make_cache_key(
                        text_digest=e["text_digest"],
                        model="openai/gpt-oss-20b",
                        prompt_version="2.0",
                        schema_version="2.0",
                    ),
                }
                for e in eligible
            ],
        )
        # Simulate crash: job left running with an already-expired lease.
        conn = connect(self.db)
        try:
            conn.execute(
                "UPDATE jobs SET state='running', lease_until='2000-01-01T00:00:00+00:00', "
                "attempts=1, updated_at='2000-01-01T00:00:00+00:00' WHERE run_id=? AND job_id=("
                "SELECT job_id FROM jobs WHERE run_id=? ORDER BY job_id ASC LIMIT 1)",
                (rid, rid),
            )
            conn.commit()
        finally:
            conn.close()
        result = process_run(self.db, rid)
        self.assertTrue(result["ok"])
        final = job_counts(self.db, rid)
        self.assertEqual(final["completed"] + final["cached"] + final["review"] + final["failed"], 3)

    def test_l_prompt_version_cache_invalidation(self) -> None:
        first = start_run(
            self.db, mock=True, limit=5, fixture_label="synthetic", prompt_version="2.0"
        )
        second = start_run(
            self.db, mock=True, limit=5, fixture_label="synthetic", prompt_version="2.1-test"
        )
        self.assertEqual(second["cache_hits"], 0)
        self.assertGreaterEqual(second["provider_calls"], 5)

    def test_m_unapproved_cannot_process(self) -> None:
        init_db(self.db)
        approve_synthetic_fixture(self.db, FIXTURE)
        conn = connect(self.db)
        try:
            conn.execute(
                "UPDATE approvals SET status='denied' "
                "WHERE approval_scope='private_analysis' AND revoked_at IS NULL"
            )
            conn.commit()
        finally:
            conn.close()
        self.assertEqual(len(list_eligible(self.db)), 0)
        out = start_run(self.db, mock=True, limit=5)
        self.assertFalse(out["ok"])
        self.assertEqual(out.get("error"), "no_approved_records")

    def test_n_synthetic_not_reportable(self) -> None:
        out = start_run(self.db, mock=True, limit=5, fixture_label="synthetic")
        self.assertTrue(out["ok"])
        conn = connect(self.db)
        try:
            reportable = count(
                conn,
                "SELECT COUNT(*) FROM analysis_results WHERE run_id=? AND reportable=1",
                (out["run_id"],),
            )
            synthetic = count(
                conn,
                "SELECT COUNT(*) FROM analysis_results WHERE run_id=? AND is_synthetic=1 AND is_mock=1",
                (out["run_id"],),
            )
        finally:
            conn.close()
        self.assertEqual(reportable, 0)
        self.assertEqual(synthetic, 5)

    def test_plan_and_status_and_export(self) -> None:
        p = plan(self.db)
        self.assertIn("actual", p)
        self.assertIn("estimates", p)
        out = start_run(self.db, mock=True, limit=3, fixture_label="synthetic")
        dash = status_dashboard(self.db, out["run_id"])
        self.assertEqual(dash["run"]["run_id"], out["run_id"])
        log_path = Path(self.tmp.name) / "log.json"
        export_processing_log(self.db, out["run_id"], log_path)
        payload = json.loads(log_path.read_text(encoding="utf-8"))
        self.assertEqual(payload["run_id"], out["run_id"])
        self.assertTrue(all("feedback" not in json.dumps(j) for j in payload["jobs"]))

    def test_cancel(self) -> None:
        from researcher.batch_runner import create_run, enqueue_jobs
        from researcher.cache import settings_digest

        eligible = list_eligible(self.db)[:5]
        rid = create_run(
            self.db,
            mode="mock",
            prompt_version="2.0",
            schema_version="2.0",
            model="openai/gpt-oss-20b",
            settings_digest=settings_digest({}),
            fixture_label="synthetic",
            limit_n=5,
            batch_size=1,
            max_retries=3,
        )
        enqueue_jobs(
            self.db,
            rid,
            [{"record_id": e["record_id"], "revision": 1, "cache_key": "x"} for e in eligible],
        )
        cancel_run(self.db, rid)
        self.assertEqual(get_run(self.db, rid)["status"], "cancelled")


if __name__ == "__main__":
    unittest.main()
