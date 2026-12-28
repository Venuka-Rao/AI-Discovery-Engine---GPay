"""Aggregate funnel and segment metrics for Phase 5 insights."""

from __future__ import annotations

import re
from collections import Counter
from typing import Any

from researcher import FRESH_RULES, HISTORICAL_RULES
from researcher.db import connect, count, fetchall
from researcher.themes import EvidenceRef, ThemeCluster, _is_unknown

_GPAY_MARKERS = re.compile(
    r"google\s*pay|gpay|gp[\s-]?ay|tez\b",
    re.I,
)
_COMPETITOR_MARKERS = re.compile(
    r"splitwise|phonepe|paytm|bhim|upi|venmo|paypal",
    re.I,
)


def _norm_sentiment(value: str | None) -> str:
    if _is_unknown(value):
        return "unknown"
    return str(value).strip().title()


def _count_bucket(
    refs: list[EvidenceRef],
    key_fn,
) -> dict[str, dict[str, int]]:
    """Return {value: {n, unknown_count}} with denominator over refs."""
    counts: Counter[str] = Counter()
    unknown = 0
    for ref in refs:
        val = key_fn(ref)
        if _is_unknown(val):
            unknown += 1
            counts["unknown"] += 1
        else:
            counts[str(val)] += 1
    denom = len(refs)
    out: dict[str, dict[str, int]] = {}
    for k, v in sorted(counts.items()):
        out[k] = {"n": v, "denominator": denom, "unknown_count": unknown if k == "unknown" else 0}
    return out


def _live_product_bucket(ref: EvidenceRef) -> str:
    if not ref.analysis:
        return "unknown"
    rel = ref.analysis.get("relevance") or {}
    pm = str(rel.get("product_mentioned") or "unknown").lower()
    if pm in ("google_pay", "gpay", "google pay"):
        return "gpay"
    if pm in ("competitor", "other_product"):
        return "competitor"
    if pm == "none":
        return "none"
    text = " ".join(
        [
            str(rel.get("explanation") or ""),
            str((ref.analysis.get("discovery") or {}).get("primary_theme") or ""),
        ]
    )
    if _GPAY_MARKERS.search(text):
        return "gpay"
    if _COMPETITOR_MARKERS.search(text):
        return "competitor"
    return "unknown"


def _historical_product_bucket(ref: EvidenceRef) -> str:
    ctx = (ref.summary + " " + ref.quote).lower()
    if "gpay" in ctx or "google pay" in ref.primary_theme_label.lower():
        return "gpay"
    if _COMPETITOR_MARKERS.search(ctx):
        return "competitor"
    return "unknown"


def compute_funnel(db_path: str | Path) -> dict[str, Any]:
    from pathlib import Path as P

    db_path = P(db_path)
    conn = connect(db_path, readonly=True)
    try:
        total_records = count(conn, "SELECT COUNT(*) FROM records")
        candidates_hist = count(
            conn,
            "SELECT COUNT(*) FROM dispositions WHERE rules_version=? AND decision='candidate'",
            (HISTORICAL_RULES,),
        )
        approved = count(
            conn,
            "SELECT COUNT(*) FROM approvals WHERE status='approved' AND revoked_at IS NULL "
            "AND approval_scope='private_analysis'",
        )
        live_ok = count(
            conn,
            """
            SELECT COUNT(*) FROM (
              SELECT ar.record_id
              FROM analysis_results ar
              INNER JOIN (
                SELECT record_id, MAX(analysis_id) AS mid FROM analysis_results
                WHERE validation_status='ok' AND is_mock=0 GROUP BY record_id
              ) x ON ar.analysis_id = x.mid
              JOIN approvals ap ON ap.record_id = ar.record_id AND ap.revision = ar.revision
                AND ap.approval_scope='private_analysis' AND ap.revoked_at IS NULL
              WHERE ap.status='approved'
            )
            """,
        )
        reportable_live = count(
            conn,
            """
            SELECT COUNT(*) FROM analysis_results ar
            INNER JOIN (
              SELECT record_id, MAX(analysis_id) AS mid FROM analysis_results
              WHERE validation_status='ok' AND is_mock=0 GROUP BY record_id
            ) x ON ar.analysis_id = x.mid
            WHERE ar.reportable=1
            """,
        )
        fresh_candidates = count(
            conn,
            "SELECT COUNT(*) FROM dispositions WHERE rules_version=? AND decision='candidate'",
            (FRESH_RULES,),
        )
    finally:
        conn.close()

    return {
        "imported_records": total_records,
        "historical_candidates": candidates_hist,
        "fresh_screen_candidates": fresh_candidates,
        "approved_for_inference": approved,
        "with_live_analysis": live_ok,
        "reportable_live": reportable_live,
        "notes": (
            "Funnel uses local SQLite only. Live analysis counts are deduplicated "
            "latest ok non-mock results for approved records."
        ),
    }


def _settlement_fields(ref: EvidenceRef) -> dict[str, str]:
    if ref.badge == "historical":
        return {
            "within_seven_days": "unknown",
            "payment_state": "unknown",
        }
    st = (ref.analysis or {}).get("settlement") or {}
    return {
        "within_seven_days": str(st.get("within_seven_days") or "unknown"),
        "payment_state": str(st.get("payment_state") or "unknown"),
    }


def _timing_bucket(ref: EvidenceRef) -> str:
    w7 = _settlement_fields(ref)["within_seven_days"].lower()
    if w7 == "yes":
        return "quick"
    if w7 == "no":
        return "delayed"
    return "unknown"


def compute_metrics(
    db_path: str | Path,
    historical: list[EvidenceRef],
    live: list[EvidenceRef],
    themes: list[ThemeCluster],
) -> dict[str, Any]:
    all_refs = historical + live
    denom_all = len(all_refs)

    sentiment_live = _count_bucket(live, lambda r: _norm_sentiment(r.sentiment))
    sentiment_hist = _count_bucket(historical, lambda r: _norm_sentiment(r.sentiment))
    sentiment_combined: Counter[str] = Counter()
    unknown_sent = 0
    for r in all_refs:
        s = _norm_sentiment(r.sentiment)
        if s == "unknown":
            unknown_sent += 1
            sentiment_combined["unknown"] += 1
        else:
            sentiment_combined[s] += 1
    known_sent = sum(v for k, v in sentiment_combined.items() if k != "unknown")
    sentiment_pct = {
        k: round(v / known_sent * 100, 1) if known_sent else 0.0
        for k, v in sorted(sentiment_combined.items())
        if k != "unknown"
    }

    live_only = [r for r in live if r.badge in ("live", "partial", "synthetic")]
    role = _count_bucket(live_only, lambda r: str((r.analysis or {}).get("context", {}).get("role") or "unknown"))
    group_type = _count_bucket(
        live_only,
        lambda r: str((r.analysis or {}).get("context", {}).get("group_type") or "unknown"),
    )
    origin = _count_bucket(
        live_only,
        lambda r: r.source or "unknown",
    )

    product_live = _count_bucket(live_only, _live_product_bucket)
    product_hist = _count_bucket(historical, _historical_product_bucket)

    settlement_live = [ _settlement_fields(r) for r in live_only ]
    w7_counts = Counter(s["within_seven_days"].lower() for s in settlement_live)
    w7_unknown = w7_counts.get("unknown", 0)
    w7_known = len(settlement_live) - w7_unknown
    w7_yes = w7_counts.get("yes", 0)
    w7_no = w7_counts.get("no", 0)
    w7_known_pct = {
        "yes": round(w7_yes / w7_known * 100, 1) if w7_known else None,
        "no": round(w7_no / w7_known * 100, 1) if w7_known else None,
        "denominator_known": w7_known,
        "unknown_excluded": w7_unknown,
        "total_n": len(settlement_live),
    }

    payment_state = _count_bucket(
        live_only,
        lambda r: _settlement_fields(r)["payment_state"],
    )

    timing_known = [r for r in live_only if _timing_bucket(r) != "unknown"]
    timing_quick = sum(1 for r in timing_known if _timing_bucket(r) == "quick")
    timing_delayed = sum(1 for r in timing_known if _timing_bucket(r) == "delayed")
    timing = {
        "quick": {"n": timing_quick, "denominator": len(timing_known), "unknown_count": len(live_only) - len(timing_known)},
        "delayed": {"n": timing_delayed, "denominator": len(timing_known), "unknown_count": len(live_only) - len(timing_known)},
        "note": "Quick vs delayed only among records with known within_seven_days.",
    }

    pain_points: list[dict[str, Any]] = []
    for ref in live_only:
        disc = (ref.analysis or {}).get("discovery") or {}
        pains = str(disc.get("pain_points") or "")
        if _is_unknown(pains):
            continue
        for chunk in re.split(r"[;|]", pains):
            chunk = chunk.strip()
            if chunk and not _is_unknown(chunk):
                sample = next((s["text"] for s in ref.evidence_spans), "")
                pain_points.append(
                    {
                        "label": chunk[:120],
                        "record_id": ref.record_id,
                        "badge": ref.badge,
                        "evidence_sample": sample,
                    }
                )

    themes_summary = [
        {
            "theme_id": t.theme_id,
            "label": t.canonical_label,
            "n": len(t.supporting_ids),
            "distinct_threads_historical": len(
                {r.thread_id for r in historical if r.record_id in t.supporting_ids and r.thread_id}
            ),
            "live_n": len(t.live_ids),
            "historical_n": len(t.historical_ids),
        }
        for t in themes
    ]

    motivations = _count_bucket(
        live_only,
        lambda r: str((r.analysis or {}).get("discovery", {}).get("motivations") or "unknown")[:80],
    )
    barriers_behavioural = _count_bucket(
        live_only,
        lambda r: str((r.analysis or {}).get("discovery", {}).get("behavioural_barriers") or "unknown")[:80],
    )
    barriers_functional = _count_bucket(
        live_only,
        lambda r: str((r.analysis or {}).get("discovery", {}).get("functional_barriers") or "unknown")[:80],
    )

    return {
        "funnel": compute_funnel(db_path),
        "coverage": {
            "historical_n": len(historical),
            "live_n": len([r for r in live if r.badge == "live"]),
            "synthetic_n": len([r for r in live if r.badge == "synthetic"]),
            "partial_n": len([r for r in live if r.badge == "partial"]),
            "combined_n": denom_all,
        },
        "sentiment": {
            "live": sentiment_live,
            "historical": sentiment_hist,
            "combined_known_percent": sentiment_pct,
            "combined": {
                "counts": dict(sentiment_combined),
                "denominator": denom_all,
                "unknown_count": unknown_sent,
                "known_denominator": known_sent,
            },
        },
        "segments": {
            "role": role,
            "group_type": group_type,
            "origin": origin,
            "product_mentioned": {
                "live": product_live,
                "historical": product_hist,
            },
        },
        "settlement": {
            "within_seven_days": w7_known_pct,
            "payment_state": payment_state,
            "timing_quick_vs_delayed": timing,
        },
        "pain_points": pain_points,
        "motivations": motivations,
        "barriers": {
            "behavioural": barriers_behavioural,
            "functional": barriers_functional,
        },
        "themes": themes_summary,
    }