"""Golden-set evaluation metrics: human labels vs AI classifications (no fabricated numbers)."""

from __future__ import annotations

from typing import Any

COMPARE_FIELDS = (
    "relevance",
    "primary_theme",
    "sentiment",
    "user_role",
    "settlement_status",
    "settlement_timing",
)

RELEVANCE_POSITIVE = "relevant"


def normalize_field(field: str, value: str | None) -> str:
    """Normalize a classification value for exact comparison."""
    if value is None:
        return "unknown"
    text = str(value).strip()
    if not text:
        return "unknown"
    if field == "primary_theme":
        return " ".join(text.casefold().split())
    return text.casefold()


def extract_ai_fields(analysis: dict[str, Any]) -> dict[str, str]:
    """Map V2 analysis JSON to the six comparable human label fields."""
    rel = analysis.get("relevance") if isinstance(analysis.get("relevance"), dict) else {}
    ctx = analysis.get("context") if isinstance(analysis.get("context"), dict) else {}
    st = analysis.get("settlement") if isinstance(analysis.get("settlement"), dict) else {}
    disc = analysis.get("discovery") if isinstance(analysis.get("discovery"), dict) else {}
    return {
        "relevance": normalize_field("relevance", rel.get("classification")),
        "primary_theme": normalize_field("primary_theme", disc.get("primary_theme")),
        "sentiment": normalize_field("sentiment", disc.get("sentiment")),
        "user_role": normalize_field("user_role", ctx.get("role")),
        "settlement_status": normalize_field("settlement_status", st.get("payment_state")),
        "settlement_timing": normalize_field("settlement_timing", st.get("within_seven_days")),
    }


def human_label_fields(label: dict[str, Any]) -> dict[str, str]:
    return {
        "relevance": normalize_field("relevance", label.get("relevance")),
        "primary_theme": normalize_field("primary_theme", label.get("primary_theme")),
        "sentiment": normalize_field("sentiment", label.get("sentiment")),
        "user_role": normalize_field("user_role", label.get("user_role")),
        "settlement_status": normalize_field("settlement_status", label.get("settlement_status")),
        "settlement_timing": normalize_field("settlement_timing", label.get("settlement_timing")),
    }


def label_is_complete(label: dict[str, Any]) -> bool:
    """All six classification fields must be present (non-empty before normalize)."""
    for field in COMPARE_FIELDS:
        raw = label.get(field)
        if raw is None or not str(raw).strip():
            return False
    return True


def fields_exact_match(human: dict[str, str], ai: dict[str, str]) -> bool:
    return all(human[f] == ai[f] for f in COMPARE_FIELDS)


def _ratio(numerator: int, denominator: int) -> float | str:
    if denominator <= 0:
        return "unavailable"
    return round(100.0 * numerator / denominator, 2)


def _float_ratio(numerator: int, denominator: int) -> float | str:
    if denominator <= 0:
        return "unavailable"
    return round(numerator / denominator, 4)


def quote_verification_rate(
    analyses: list[tuple[str, dict[str, Any], str]],
) -> dict[str, Any]:
    """Fraction of AI evidence spans that are exact substrings of source text."""
    verified = 0
    total = 0
    for _rid, analysis, source_text in analyses:
        items = analysis.get("evidence") if isinstance(analysis.get("evidence"), list) else []
        for item in items:
            if not isinstance(item, dict):
                continue
            quote = item.get("text")
            if not quote or not str(quote).strip():
                continue
            total += 1
            if str(quote) in (source_text or ""):
                verified += 1
    rate = _ratio(verified, total)
    return {
        "verified_spans": verified,
        "total_spans": total,
        "quote_verification_rate_pct": rate if total else "pending",
    }


def _relevance_confusion(pairs: list[tuple[str, str]]) -> dict[str, Any]:
    """pairs: (human_relevance, ai_relevance) normalized."""
    labels = sorted({h for h, _ in pairs} | {a for _, a in pairs})
    matrix: dict[str, dict[str, int]] = {h: {a: 0 for a in labels} for h in labels}
    for h, a in pairs:
        matrix[h][a] = matrix[h].get(a, 0) + 1

    tp = sum(1 for h, a in pairs if h == RELEVANCE_POSITIVE and a == RELEVANCE_POSITIVE)
    fp = sum(1 for h, a in pairs if h != RELEVANCE_POSITIVE and a == RELEVANCE_POSITIVE)
    fn = sum(1 for h, a in pairs if h == RELEVANCE_POSITIVE and a != RELEVANCE_POSITIVE)
    tn = sum(1 for h, a in pairs if h != RELEVANCE_POSITIVE and a != RELEVANCE_POSITIVE)

    precision = _float_ratio(tp, tp + fp)
    recall = _float_ratio(tp, tp + fn)
    f1: float | str = "unavailable"
    if isinstance(precision, float) and isinstance(recall, float) and (precision + recall) > 0:
        f1 = round(2 * precision * recall / (precision + recall), 4)
    elif precision == "unavailable" or recall == "unavailable":
        f1 = "unavailable"

    return {
        "labels": labels,
        "matrix": matrix,
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "positive_class": RELEVANCE_POSITIVE,
        "pairs_n": len(pairs),
    }


def compute_evaluation(
    *,
    golden_n: int,
    human_labels: dict[str, dict[str, Any]],
    ai_by_id: dict[str, dict[str, Any]],
    source_by_id: dict[str, str],
    labels_locked: bool,
    all_golden_labelled: bool,
) -> dict[str, Any]:
    """
    Build evaluation metrics dict. Returns pending placeholders when data is incomplete.
    golden_n: size of golden set (N).
    human_labels: record_id -> label row dict.
    ai_by_id: record_id -> V2 analysis JSON.
    """
    if not labels_locked or not all_golden_labelled:
        return {
            "status": "pending",
            "reason": "human_labels_incomplete_or_unlocked",
            "golden_n": golden_n,
            "labelled_n": sum(1 for lid in human_labels if label_is_complete(human_labels[lid])),
            "compared_n": 0,
            "exact_agreement_n": 0,
            "coverage_pct": "pending",
            "agreement_pct": "pending",
            "per_field_accuracy_pct": {f: "pending" for f in COMPARE_FIELDS},
            "relevance": "pending",
            "quote_verification": "pending",
            "disagreements": [],
        }

    if not ai_by_id:
        labelled_complete = sum(1 for lid in human_labels if label_is_complete(human_labels[lid]))
        return {
            "status": "pending",
            "reason": "ai_predictions_missing",
            "golden_n": golden_n,
            "labelled_n": labelled_complete,
            "compared_n": 0,
            "exact_agreement_n": 0,
            "coverage_pct": "pending",
            "agreement_pct": "pending",
            "per_field_accuracy_pct": {f: "pending" for f in COMPARE_FIELDS},
            "relevance": "pending",
            "quote_verification": "pending",
            "disagreements": [],
        }

    compared: list[str] = []
    exact_n = 0
    per_field_correct = {f: 0 for f in COMPARE_FIELDS}
    per_field_denom = {f: 0 for f in COMPARE_FIELDS}
    disagreements: list[dict[str, Any]] = []
    relevance_pairs: list[tuple[str, str]] = []
    quote_inputs: list[tuple[str, dict[str, Any], str]] = []

    for rid, label in human_labels.items():
        if not label_is_complete(label):
            continue
        ai_raw = ai_by_id.get(rid)
        if not ai_raw:
            continue
        human = human_label_fields(label)
        ai = extract_ai_fields(ai_raw)
        compared.append(rid)
        if fields_exact_match(human, ai):
            exact_n += 1
        else:
            diff_fields = [f for f in COMPARE_FIELDS if human[f] != ai[f]]
            disagreements.append(
                {
                    "record_id": rid,
                    "fields": diff_fields,
                    "human": {f: human[f] for f in diff_fields},
                    "ai": {f: ai[f] for f in diff_fields},
                }
            )
        for f in COMPARE_FIELDS:
            per_field_denom[f] += 1
            if human[f] == ai[f]:
                per_field_correct[f] += 1
        relevance_pairs.append((human["relevance"], ai["relevance"]))
        quote_inputs.append((rid, ai_raw, source_by_id.get(rid, "")))

    m = len(compared)
    per_field_accuracy = {
        f: _ratio(per_field_correct[f], per_field_denom[f]) for f in COMPARE_FIELDS
    }
    relevance_metrics = _relevance_confusion(relevance_pairs) if relevance_pairs else "pending"
    quote_metrics = quote_verification_rate(quote_inputs)

    return {
        "status": "ok" if m > 0 else "pending",
        "reason": None if m > 0 else "no_comparable_pairs",
        "golden_n": golden_n,
        "labelled_n": sum(1 for lid in human_labels if label_is_complete(human_labels[lid])),
        "compared_n": m,
        "exact_agreement_n": exact_n,
        "coverage_pct": _ratio(m, golden_n),
        "agreement_pct": _ratio(exact_n, m),
        "per_field_accuracy_pct": per_field_accuracy,
        "relevance": relevance_metrics,
        "quote_verification": quote_metrics,
        "disagreements": disagreements,
    }


def evaluation_markdown(report: dict[str, Any]) -> str:
    lines = [
        "# Golden-set evaluation report",
        "",
        f"- Status: **{report.get('status', 'pending')}**",
        f"- Golden set size (N): **{report.get('golden_n', '?')}**",
        f"- Human labels complete: **{report.get('labelled_n', '?')}**",
        f"- Compared pairs (M): **{report.get('compared_n', '?')}**",
        f"- Exact agreement (A): **{report.get('exact_agreement_n', '?')}**",
        f"- Coverage (M/N): **{report.get('coverage_pct', 'pending')}%**"
        if isinstance(report.get("coverage_pct"), (int, float))
        else f"- Coverage (M/N): **{report.get('coverage_pct', 'pending')}**",
        f"- Agreement (A/M): **{report.get('agreement_pct', 'pending')}%**"
        if isinstance(report.get("agreement_pct"), (int, float))
        else f"- Agreement (A/M): **{report.get('agreement_pct', 'pending')}**",
        f"- AI predictions available (frozen, hidden until lock): "
        f"**{report.get('ai_predictions_available', 'pending')}** / {report.get('golden_n', '?')}",
        "",
    ]
    missing_ai = report.get("ai_predictions_missing_ids") or []
    if missing_ai:
        lines.append(f"- AI missing IDs: `{', '.join(missing_ai)}`")
        lines.append("")
    if report.get("status") != "ok":
        reason = report.get("reason") or "incomplete"
        lines.append(
            f"_Metrics pending until blind labels are locked "
            f"(predictions are not shown in the label UI). Reason: {reason}._"
        )
        lines.append("")
        return "\n".join(lines)

    lines.append("## Per-field accuracy (%)")
    lines.append("")
    for field in COMPARE_FIELDS:
        val = report.get("per_field_accuracy_pct", {}).get(field, "pending")
        lines.append(f"- {field}: **{val}**")
    lines.append("")

    rel = report.get("relevance")
    if isinstance(rel, dict):
        lines.append("## Relevance (positive class: relevant)")
        lines.append("")
        lines.append(f"- Precision: **{rel.get('precision')}**")
        lines.append(f"- Recall: **{rel.get('recall')}**")
        lines.append(f"- F1: **{rel.get('f1')}**")
        lines.append(f"- Confusion matrix (human rows × AI cols): `{rel.get('matrix')}`")
        lines.append("")

    qv = report.get("quote_verification")
    if isinstance(qv, dict):
        lines.append("## Quote verification")
        lines.append("")
        lines.append(f"- Rate: **{qv.get('quote_verification_rate_pct')}**")
        lines.append(f"- Spans: {qv.get('verified_spans')}/{qv.get('total_spans')}")
        lines.append("")

    disagreements = report.get("disagreements") or []
    lines.append(f"## Classification disagreements ({len(disagreements)})")
    lines.append("")
    if not disagreements:
        lines.append("_None — full exact match on compared rows._")
    else:
        for row in disagreements[:50]:
            lines.append(f"- `{row['record_id']}`: {', '.join(row['fields'])}")
    lines.append("")
    return "\n".join(lines)