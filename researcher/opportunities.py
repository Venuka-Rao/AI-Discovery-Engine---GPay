"""Opportunity candidates and PRD-weighted scoring."""

from __future__ import annotations

from typing import Any

from researcher.themes import EvidenceRef, ThemeCluster, _is_unknown

SCORE_WEIGHTS = {
    "frequency": 0.20,
    "severity": 0.20,
    "metric_link": 0.25,
    "product_influence": 0.15,
    "confidence": 0.10,
    "source_consistency": 0.10,
}

DIMENSIONS = tuple(SCORE_WEIGHTS.keys())


def opportunity_index(scores: dict[str, int | None], *, equal_weights: bool = False) -> float | None:
    """100 * sum(w * (score-1)/4) when all six dimensions are present (1-5)."""
    vals: list[int] = []
    for dim in DIMENSIONS:
        s = scores.get(dim)
        if s is None:
            return None
        if not isinstance(s, int) or s < 1 or s > 5:
            return None
        vals.append(s)
    if len(vals) != 6:
        return None
    if equal_weights:
        w = 1.0 / 6.0
        return round(100.0 * sum(w * (s - 1) / 4.0 for s in vals), 2)
    total = 0.0
    for dim in DIMENSIONS:
        s = int(scores[dim])
        total += SCORE_WEIGHTS[dim] * (s - 1) / 4.0
    return round(100.0 * total, 2)


def _distinct_threads(refs: list[EvidenceRef], ids: set[str]) -> int:
    threads = set()
    for r in refs:
        if r.record_id not in ids:
            continue
        if r.thread_id:
            threads.add(r.thread_id)
        else:
            threads.add(f"{r.badge}:{r.record_id}")
    return len(threads)


def _counterexample_ids(
    historical: list[EvidenceRef],
    live: list[EvidenceRef],
) -> list[str]:
    found: list[str] = []
    for ref in historical:
        if ref.primary_theme_label == "Timing" and ref.sentiment.lower() in ("positive", "mixed"):
            found.append(ref.record_id)
    for ref in live:
        st = (ref.analysis or {}).get("settlement") or {}
        if str(st.get("within_seven_days") or "").lower() == "yes":
            found.append(ref.record_id)
    return sorted(set(found))


def _score_frequency(theme: ThemeCluster, all_refs: list[EvidenceRef], max_threads: int) -> tuple[int | None, str]:
    n = len(theme.supporting_ids)
    if n < 1:
        return None, "no_support"
    threads = _distinct_threads(all_refs, set(theme.supporting_ids))
    if n == 1 and threads == 1:
        return 1, f"isolated (n={n}, threads={threads})"
    if threads >= max(3, max_threads * 0.4) or n >= 8:
        return 5, f"among most recurrent (n={n}, threads={threads})"
    if n >= 2 or threads >= 2:
        return 3, f"recurs across records (n={n}, threads={threads})"
    return 1, f"isolated (n={n}, threads={threads})"


def _score_severity(theme: ThemeCluster, live_refs: dict[str, EvidenceRef]) -> tuple[int | None, str]:
    severities = []
    neg = 0
    for rid in theme.supporting_ids:
        ref = live_refs.get(rid)
        if not ref or not ref.analysis:
            continue
        disc = ref.analysis.get("discovery") or {}
        sev = str(disc.get("severity") or "unknown").lower()
        if not _is_unknown(sev):
            severities.append(sev)
        if str(disc.get("sentiment") or "").lower() in ("negative", "very_negative"):
            neg += 1
    if severities:
        if any(s in ("high", "critical", "severe") for s in severities) or neg >= 3:
            return 5, "explicit material burden in multiple live codings"
        if any(s in ("medium", "moderate") for s in severities) or neg >= 1:
            return 3, "repeated effort or confusion indicated"
        return 1, "minor inconvenience in coded severity"
    # Historical-only theme
    if theme.historical_n >= 3 and theme.canonical_label in ("Follow-up", "Timing"):
        return 3, "historical summaries describe repeated effort (no live severity field)"
    if theme.historical_n >= 1:
        return 1, "historical-only; severity not coded in live analyses"
    return None, "insufficient severity evidence"


def _score_metric_link(theme: ThemeCluster, live_refs: dict[str, EvidenceRef]) -> tuple[int | None, str]:
    if theme.canonical_label == "Timing" or "timing" in theme.canonical_label.lower():
        return 4, "timing theme linked to settlement window metric"
    known_w7 = 0
    for rid in theme.live_ids:
        ref = live_refs.get(rid)
        if not ref or not ref.analysis:
            continue
        w7 = str((ref.analysis.get("settlement") or {}).get("within_seven_days") or "unknown")
        if not _is_unknown(w7):
            known_w7 += 1
    if known_w7 >= 2:
        return 4, f"within_seven_days asserted for {known_w7} live records in theme"
    if theme.historical_n >= 5 and theme.canonical_label == "Timing":
        return 3, "historical timing theme; plausible seven-day closure link"
    if theme.historical_n >= 1 and known_w7 == 0:
        return None, "no within_seven_days assertions in supporting live rows"
    return None, "metric link not established from data"


def _score_product_influence(theme: ThemeCluster, live_refs: dict[str, EvidenceRef]) -> tuple[int | None, str]:
    gpay = 0
    app_mediated = 0
    for rid in theme.live_ids:
        ref = live_refs.get(rid)
        if not ref or not ref.analysis:
            continue
        pm = str((ref.analysis.get("relevance") or {}).get("product_mentioned") or "unknown").lower()
        if pm in ("google_pay", "gpay", "google pay"):
            gpay += 1
        if not _is_unknown(pm) and pm != "none":
            app_mediated += 1
    if gpay >= 2:
        return 5, f"Google Pay explicitly referenced in {gpay} live records"
    if gpay == 1 or app_mediated >= 2:
        return 3, "some app-mediated product references in theme"
    if theme.live_n == 0 and theme.historical_n >= 1:
        return 1, "mostly external/social context in historical sample"
    if theme.live_n >= 1 and gpay == 0 and app_mediated == 0:
        return 1, "live records lack explicit product mention"
    return None, "product influence unclear"


def _score_confidence(theme: ThemeCluster, live_refs: dict[str, EvidenceRef]) -> tuple[int | None, str]:
    highs = 0
    lows = 0
    for rid in theme.live_ids:
        ref = live_refs.get(rid)
        if not ref or not ref.analysis:
            continue
        conf = str((ref.analysis.get("review") or {}).get("confidence") or "unknown").lower()
        if conf == "high":
            highs += 1
        elif conf in ("low", "medium"):
            lows += 1
    if highs >= 2:
        return 5, "multiple high-confidence live analyses"
    if highs >= 1:
        return 4, "at least one high-confidence live analysis"
    if theme.historical_n >= 3 and theme.live_n >= 1:
        return 3, "historical pattern plus live corroboration"
    if theme.historical_n >= 2:
        return 3, "multiple consistent historical summaries"
    if theme.live_n == 1:
        return 2, "single live corroboration only"
    if theme.historical_n == 1:
        return 2, "single historical case"
    return None, "ambiguous confidence"


def _score_source_consistency(
    theme: ThemeCluster,
    historical: list[EvidenceRef],
    live: list[EvidenceRef],
    counterexamples: list[str],
) -> tuple[int | None, str]:
    sources = set()
    for r in historical:
        if r.record_id in theme.supporting_ids:
            sources.add(f"historical:{r.source}")
    for r in live:
        if r.record_id in theme.supporting_ids:
            sources.add(f"live:{r.source}")
    nsrc = len(sources)
    has_contrast = any(cid in theme.supporting_ids for cid in counterexamples) or bool(counterexamples)
    if nsrc >= 3 and has_contrast:
        return 5, f"{nsrc} source contexts; counterexample examined"
    if nsrc >= 2:
        return 3, f"{nsrc} independent contexts"
    if nsrc == 1 and theme.historical_n >= 2:
        return 2, "single source family with multiple historical items"
    if nsrc == 1:
        return 1, "one context only"
    return None, "source mix unknown"


def _opportunity_statement(theme: ThemeCluster) -> tuple[str, str, str, str]:
    label = theme.canonical_label
    if label in ("Follow-up", "Timing", "Visibility", "Recording"):
        segment = "group expense participants (historical Reddit / store reviews)"
        behaviour = f"experiences friction related to {label.lower()}"
        outcome = "faster perceived settlement closure or reduced follow-up burden"
        control = "partially addressable via reminders, status clarity, and UX copy"
    else:
        segment = "users describing shared expenses in pilot sample"
        behaviour = f"reports issues clustered as: {label}"
        outcome = "improved trust in balance accuracy and settlement flow"
        control = "partially addressable where product surfaces balances and settlement state"
    return segment, behaviour, outcome, control


def build_opportunities(
    themes: list[ThemeCluster],
    historical: list[EvidenceRef],
    live: list[EvidenceRef],
) -> list[dict[str, Any]]:
    all_refs = historical + live
    live_refs = {r.record_id: r for r in live}
    counter_ids = _counterexample_ids(historical, live)
    max_threads = max((_distinct_threads(all_refs, set(t.supporting_ids)) for t in themes), default=1)

    opportunities: list[dict[str, Any]] = []
    for theme in themes:
        if not theme.supporting_ids:
            continue
        if theme.historical_n + theme.live_n + theme.synthetic_n < 1:
            continue

        scores: dict[str, int | None] = {}
        rationales: dict[str, str] = {}
        for dim, fn in (
            ("frequency", lambda: _score_frequency(theme, all_refs, max_threads)),
            ("severity", lambda: _score_severity(theme, live_refs)),
            ("metric_link", lambda: _score_metric_link(theme, live_refs)),
            ("product_influence", lambda: _score_product_influence(theme, live_refs)),
            ("confidence", lambda: _score_confidence(theme, live_refs)),
            ("source_consistency", lambda: _score_source_consistency(theme, historical, live, counter_ids)),
        ):
            val, why = fn()
            scores[dim] = val
            rationales[dim] = why

        index = opportunity_index(scores, equal_weights=False)
        index_equal = opportunity_index(scores, equal_weights=True)
        ranked = index is not None

        supporting = [rid for rid in theme.supporting_ids if rid in {r.record_id for r in all_refs}]
        opposing = [cid for cid in counter_ids if cid not in theme.supporting_ids][:5]

        segment, behaviour, outcome, control = _opportunity_statement(theme)
        limitations = []
        if theme.live_n < 3:
            limitations.append("pilot live sample is small; exploratory only")
        if any(scores[d] is None for d in DIMENSIONS):
            limitations.append("one or more scoring dimensions left blank (unranked)")

        opp_id = f"O{theme.theme_id[1:]}"
        counter_in_support = [cid for cid in counter_ids if cid in theme.supporting_ids]
        counterexample_note = (
            f"Counterexample within theme: {', '.join(counter_in_support)}"
            if counter_in_support
            else (
                f"Opposing settlement pattern IDs: {', '.join(opposing)}"
                if opposing
                else "No counterexample located in approved corpus"
            )
        )

        opportunities.append(
            {
                "opportunity_id": opp_id,
                "theme_id": theme.theme_id,
                "title": theme.canonical_label,
                "segment": segment,
                "behaviour": behaviour,
                "outcome": outcome,
                "controllability": control,
                "observation": (
                    f"Theme '{theme.canonical_label}' appears across {len(theme.supporting_ids)} "
                    f"approved references ({theme.historical_n} historical, {theme.live_n} live, "
                    f"{theme.synthetic_n} synthetic)."
                ),
                "hypothesis": (
                    f"Addressing {theme.canonical_label.lower()} friction could improve settlement "
                    "perception; requires primary validation."
                ),
                "supporting_ids": supporting,
                "opposing_ids": opposing,
                "counterexample_note": counterexample_note,
                "limitations": limitations,
                "falsifying_question": (
                    f"What would convince you that '{theme.canonical_label}' is not driving "
                    "avoidance or delayed settlement for this segment?"
                ),
                "scores": scores,
                "score_rationales": rationales,
                "weights": SCORE_WEIGHTS,
                "priority_index": index,
                "priority_index_equal_weights": index_equal,
                "ranked": ranked,
            }
        )

    ranked_ops = [o for o in opportunities if o["ranked"]]
    ranked_ops.sort(key=lambda o: (-(o["priority_index"] or 0), o["opportunity_id"]))
    unranked_ops = [o for o in opportunities if not o["ranked"]]
    unranked_ops.sort(key=lambda o: o["opportunity_id"])
    equal_order = sorted(
        [o for o in opportunities if o["priority_index_equal_weights"] is not None],
        key=lambda o: (-o["priority_index_equal_weights"], o["opportunity_id"]),
    )
    for i, o in enumerate(equal_order, start=1):
        o["equal_weight_rank"] = i

    return ranked_ops + unranked_ops