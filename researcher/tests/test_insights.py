"""Phase 5 insights unit tests (fixtures only, no network)."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from researcher.opportunities import SCORE_WEIGHTS, opportunity_index
from researcher.publish import PublicationError, build_insights_payload, publish_insights
from researcher.themes import TAXONOMY_VERSION, build_taxonomy, jaccard, load_historical_evidence
from researcher.themes import EvidenceRef, _tokenize


class ScoringFormulaTests(unittest.TestCase):
    def test_index_all_fives(self) -> None:
        scores = {k: 5 for k in SCORE_WEIGHTS}
        self.assertEqual(opportunity_index(scores), 100.0)

    def test_index_all_ones(self) -> None:
        scores = {k: 1 for k in SCORE_WEIGHTS}
        self.assertEqual(opportunity_index(scores), 0.0)

    def test_index_midpoint_threes(self) -> None:
        scores = {k: 3 for k in SCORE_WEIGHTS}
        self.assertEqual(opportunity_index(scores), 50.0)

    def test_unranked_when_dimension_missing(self) -> None:
        scores = {k: 3 for k in SCORE_WEIGHTS}
        scores["metric_link"] = None
        self.assertIsNone(opportunity_index(scores))

    def test_prv_weighted_example(self) -> None:
        scores = {
            "frequency": 3,
            "severity": 3,
            "metric_link": 4,
            "product_influence": 2,
            "confidence": 3,
            "source_consistency": 3,
        }
        expected = round(
            100.0
            * sum(SCORE_WEIGHTS[d] * (scores[d] - 1) / 4.0 for d in SCORE_WEIGHTS),
            2,
        )
        self.assertEqual(opportunity_index(scores), expected)


class ThemeClusteringTests(unittest.TestCase):
    def test_jaccard_merge(self) -> None:
        a = _tokenize("ease of tracking shared expenses")
        b = _tokenize("tracking shared expenses easily")
        self.assertGreaterEqual(jaccard(a, b), 0.5)

    def test_cluster_assigns_stable_ids(self) -> None:
        hist = [
            EvidenceRef("P1", "historical", "Follow-up", sentiment="Negative"),
            EvidenceRef("P2", "historical", "Timing", sentiment="Negative"),
        ]
        live = [
            EvidenceRef(
                "A1",
                "live",
                "ease of tracking shared expenses",
                sentiment="neutral",
            ),
            EvidenceRef(
                "A2",
                "live",
                "tracking shared expenses",
                sentiment="neutral",
            ),
        ]
        themes, mapping = build_taxonomy(hist, live)
        self.assertTrue(any(t.theme_id == "T001" for t in themes))
        self.assertNotEqual(mapping["P1"], mapping["P2"])
        self.assertEqual(mapping["A1"], mapping["A2"])


class MetricsUnknownExclusionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_sentiment_unknown_excluded_from_percent(self) -> None:
        from researcher.db import init_db
        from researcher.metrics import compute_metrics

        db = str(self.root / "empty.sqlite")
        init_db(db)
        hist = [
            EvidenceRef("H1", "historical", "Timing", sentiment="unknown"),
            EvidenceRef("H2", "historical", "Timing", sentiment="Negative"),
        ]
        live: list[EvidenceRef] = []
        metrics = compute_metrics(db, hist, live, [])
        comb = metrics["sentiment"]["combined"]
        self.assertEqual(comb["unknown_count"], 1)
        self.assertEqual(comb["known_denominator"], 1)
        self.assertEqual(metrics["sentiment"]["combined_known_percent"].get("Negative"), 100.0)


class PublishFixtureTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.evidence = self.root / "evidence.json"
        self.evidence.write_text(
            json.dumps(
                [
                    {
                        "id": "HX1",
                        "source": "Reddit",
                        "context": "General",
                        "theme": "Follow-up",
                        "sentiment": "Negative",
                        "summary": "Pilot historical row",
                        "quote": "",
                        "url": "https://example.com/x",
                    }
                ]
            ),
            encoding="utf-8",
        )
        # Minimal sqlite with no live rows — use empty db via init
        from researcher.db import init_db

        self.db = str(self.root / "runs.sqlite")
        init_db(self.db)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_historical_only_publish(self) -> None:
        out = self.root / "insights.json"
        result = publish_insights(self.db, self.evidence, out, None)
        self.assertTrue(result["ok"])
        payload = json.loads(out.read_text(encoding="utf-8"))
        self.assertEqual(payload["taxonomy_version"], TAXONOMY_VERSION)
        self.assertEqual(payload["meta"]["historical_n"], 1)
        self.assertEqual(payload["meta"]["live_n"], 0)

    def test_unsupported_id_raises(self) -> None:
        hist = load_historical_evidence(self.evidence)
        live: list[EvidenceRef] = []
        from researcher.opportunities import build_opportunities
        from researcher.themes import build_taxonomy

        themes, _ = build_taxonomy(hist, live)
        opps = build_opportunities(themes, hist, live)
        opps[0]["supporting_ids"] = ["NOT_REAL"]
        from researcher.publish import _validate_ids

        with self.assertRaises(PublicationError):
            _validate_ids(opps, {"HX1"})


if __name__ == "__main__":
    unittest.main()