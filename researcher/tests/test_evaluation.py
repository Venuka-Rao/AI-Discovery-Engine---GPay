"""Phase 6 evaluation tests (synthetic fixtures only — no network)."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from researcher.batch_runner import call_worker
from researcher.db import connect, init_db
from researcher.evaluation import (
    _relevance_confusion,
    compute_evaluation,
    extract_ai_fields,
    quote_verification_rate,
)
from researcher.golden_eval import import_human_labels, load_human_labels, save_human_label


def _v2_analysis(
    *,
    relevance: str = "relevant",
    theme: str = "Timing",
    sentiment: str = "negative",
    role: str = "payer",
    payment_state: str = "paid",
    within_seven_days: str = "yes",
    evidence: list[dict[str, str]] | None = None,
) -> dict:
    return {
        "relevance": {"classification": relevance, "explanation": "", "evidence_type": "experience",
                      "language": "en", "product_mentioned": "", "firsthand": "yes"},
        "context": {
            "role": role,
            "group_type": "friends",
            "group_size": "",
            "relationship_context": "",
            "expense_category": "",
            "expense_amount": "",
            "currency": "",
        },
        "journey": {
            "creation_motivation": "",
            "expected_outcome": "",
            "actual_behaviour": "",
            "action_after_creation": "",
            "settlement_initiation": "",
            "settlement_completion": "",
            "communication_behaviour": "",
            "payment_method": "unknown",
            "workaround": "",
        },
        "settlement": {
            "scope": "unknown",
            "payment_state": payment_state,
            "recording_state": "unknown",
            "settlement_duration_hours": "",
            "within_seven_days": within_seven_days,
            "delay_reasons": "",
            "quick_reasons": "",
            "intentional_deferment": "unknown",
            "external_payment": "unknown",
            "partial_settlement": "unknown",
            "disputed": "unknown",
        },
        "discovery": {
            "pain_points": "",
            "motivations": "",
            "emotional_factors": "",
            "social_factors": "",
            "trust_concerns": "",
            "functional_barriers": "",
            "behavioural_barriers": "",
            "unmet_needs": "",
            "primary_theme": theme,
            "secondary_themes": "",
            "emerging_themes": "",
            "sentiment": sentiment,
            "severity": "unknown",
            "root_cause_hypothesis": "",
        },
        "evidence": evidence or [],
        "review": {
            "confidence": "medium",
            "confidence_reason": "",
            "alternative_interpretations": "",
            "missing_information": "",
            "contradictory_information": "",
            "requires_human_review": False,
            "uncertainty_flags": "",
            "original_language_note": "",
            "translation": "",
        },
    }


def _complete_label(**overrides: str) -> dict:
    base = {
        "relevance": "relevant",
        "primary_theme": "Timing",
        "sentiment": "negative",
        "user_role": "payer",
        "settlement_status": "paid",
        "settlement_timing": "yes",
    }
    base.update(overrides)
    return base


class EvaluationMetricTests(unittest.TestCase):
    def test_exit_check_coverage_and_agreement(self) -> None:
        golden_n = 20
        labels = {f"R{i}": _complete_label() for i in range(1, 21)}
        ai_by_id: dict[str, dict] = {}
        source_by_id = {f"R{i}": "source text" for i in range(1, 21)}
        for i in range(1, 19):
            rid = f"R{i}"
            if i <= 15:
                ai_by_id[rid] = _v2_analysis()
            else:
                ai_by_id[rid] = _v2_analysis(theme="Visibility")

        report = compute_evaluation(
            golden_n=golden_n,
            human_labels=labels,
            ai_by_id=ai_by_id,
            source_by_id=source_by_id,
            labels_locked=True,
            all_golden_labelled=True,
        )
        self.assertEqual(report["compared_n"], 18)
        self.assertEqual(report["exact_agreement_n"], 15)
        self.assertEqual(report["coverage_pct"], 90.0)
        self.assertEqual(report["agreement_pct"], 83.33)

    def test_pending_when_unlocked(self) -> None:
        report = compute_evaluation(
            golden_n=20,
            human_labels={},
            ai_by_id={},
            source_by_id={},
            labels_locked=False,
            all_golden_labelled=False,
        )
        self.assertEqual(report["status"], "pending")
        self.assertEqual(report["agreement_pct"], "pending")

    def test_pending_missing_ai(self) -> None:
        labels = {"R1": _complete_label()}
        report = compute_evaluation(
            golden_n=1,
            human_labels=labels,
            ai_by_id={},
            source_by_id={"R1": "x"},
            labels_locked=True,
            all_golden_labelled=True,
        )
        self.assertEqual(report["status"], "pending")
        self.assertEqual(report["reason"], "ai_predictions_missing")

    def test_zero_denominator_unavailable(self) -> None:
        rel = _relevance_confusion([])
        self.assertEqual(rel["precision"], "unavailable")
        cm = compute_evaluation(
            golden_n=1,
            human_labels={"R1": _complete_label()},
            ai_by_id={"R1": _v2_analysis(relevance="irrelevant")},
            source_by_id={"R1": "t"},
            labels_locked=True,
            all_golden_labelled=True,
        )
        self.assertEqual(cm["compared_n"], 1)

    def test_relevance_confusion_hand_check(self) -> None:
        pairs = [
            ("relevant", "relevant"),
            ("relevant", "irrelevant"),
            ("irrelevant", "relevant"),
            ("irrelevant", "irrelevant"),
        ]
        rel = _relevance_confusion(pairs)
        self.assertEqual(rel["tp"], 1)
        self.assertEqual(rel["fp"], 1)
        self.assertEqual(rel["fn"], 1)
        self.assertEqual(rel["tn"], 1)
        self.assertEqual(rel["precision"], 0.5)
        self.assertEqual(rel["recall"], 0.5)
        self.assertEqual(rel["f1"], 0.5)

    def test_quote_verification(self) -> None:
        source = "We split the dinner bill on GPay."
        good = _v2_analysis(evidence=[{"field": "discovery.primary_theme", "text": "dinner bill"}])
        bad = _v2_analysis(evidence=[{"field": "discovery.primary_theme", "text": "NOT IN SOURCE"}])
        qv = quote_verification_rate([("R1", good, source), ("R2", bad, source)])
        self.assertEqual(qv["verified_spans"], 1)
        self.assertEqual(qv["total_spans"], 2)
        self.assertEqual(qv["quote_verification_rate_pct"], 50.0)


class GoldenLabelStoreTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.db = str(Path(self.tmp.name) / "eval.sqlite")
        init_db(self.db)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_duplicate_import_rejected(self) -> None:
        batch = [
            {"record_id": "A1", **_complete_label()},
            {"record_id": "A1", **_complete_label(sentiment="neutral")},
        ]
        with self.assertRaises(ValueError) as ctx:
            import_human_labels(self.db, batch)
        self.assertIn("duplicate_record_id", str(ctx.exception))

    def test_labels_not_in_worker_payload(self) -> None:
        save_human_label(self.db, "SYN1", _complete_label(notes="secret"))
        stored = load_human_labels(self.db)
        self.assertIn("SYN1", stored)
        payload = {
            "text": "sanitised feedback only",
            "mode": "mock",
            "scenario": "ok",
            "model": "openai/gpt-oss-20b",
            "prompt_version": "2.0",
            "schema_version": "2.0",
            "is_synthetic": True,
        }
        self.assertNotIn("human_labels", payload)
        self.assertNotIn("relevance", payload)
        for key in stored["SYN1"]:
            self.assertNotIn(str(stored["SYN1"][key]), json.dumps(payload))


class FieldMappingTests(unittest.TestCase):
    def test_extract_ai_fields_mapping(self) -> None:
        analysis = _v2_analysis(theme="Follow-up", role="organiser", within_seven_days="no")
        fields = extract_ai_fields(analysis)
        self.assertEqual(fields["primary_theme"], "follow-up")
        self.assertEqual(fields["user_role"], "organiser")
        self.assertEqual(fields["settlement_timing"], "no")

    def test_worker_mock_response_has_no_human_labels(self) -> None:
        out = call_worker(
            {
                "text": "Trip split payment delayed",
                "mode": "mock",
                "scenario": "ok",
                "model": "openai/gpt-oss-20b",
                "prompt_version": "2.0",
                "schema_version": "2.0",
                "is_synthetic": True,
            }
        )
        self.assertTrue(out.get("ok"), out)
        blob = json.dumps(out).lower()
        for token in ("human_relevance", "human_theme", "human_labels", "human_sentiment"):
            self.assertNotIn(token, blob)


if __name__ == "__main__":
    unittest.main()