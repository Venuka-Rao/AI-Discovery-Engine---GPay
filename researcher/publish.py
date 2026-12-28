"""Publish deterministic Phase 5 insights JSON and markdown report."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from researcher.metrics import compute_metrics
from researcher.opportunities import build_opportunities
from researcher.themes import TAXONOMY_VERSION, load_corpus


class PublicationError(Exception):
    """Invalid IDs or corpus state blocks publication."""


def _approved_id_set(historical_ids: set[str], live_ids: set[str]) -> set[str]:
    return historical_ids | live_ids


def _validate_ids(opportunities: list[dict[str, Any]], allowed: set[str]) -> None:
    for opp in opportunities:
        for rid in opp.get("supporting_ids", []) + opp.get("opposing_ids", []):
            if rid and rid not in allowed:
                raise PublicationError(f"Unsupported ID in opportunities: {rid}")


def _record_ref_rows(
    historical: list,
    live: list,
    theme_map: dict[str, str],
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for ref in historical + live:
        rows.append(
            {
                "record_id": ref.record_id,
                "badge": ref.badge,
                "theme_id": theme_map.get(ref.record_id),
                "source": ref.source,
                "thread_id": ref.thread_id or None,
                "sentiment": ref.sentiment,
                "summary": ref.summary[:240] if ref.summary else None,
                "historical_quote": ref.quote[:200] if ref.badge == "historical" and ref.quote else None,
                "evidence_spans": ref.evidence_spans if ref.badge != "historical" else ref.evidence_spans,
            }
        )
    rows.sort(key=lambda r: r["record_id"])
    return rows


def _theme_rows(themes: list) -> list[dict[str, Any]]:
    out = []
    for t in themes:
        out.append(
            {
                "theme_id": t.theme_id,
                "canonical_label": t.canonical_label,
                "member_labels": t.member_labels,
                "secondary_themes": t.secondary_themes,
                "contradictory_notes": t.contradictory_notes,
                "merge_rationale": t.merge_rationale,
                "supporting_ids": t.supporting_ids,
                "historical_ids": t.historical_ids,
                "live_ids": t.live_ids,
                "synthetic_ids": t.synthetic_ids,
            }
        )
    out.sort(key=lambda x: x["theme_id"])
    return out


def build_insights_payload(
    db_path: str | Path,
    evidence_json_path: str | Path | None,
) -> dict[str, Any]:
    historical, live, themes, theme_map = load_corpus(db_path, evidence_json_path)
    metrics = compute_metrics(db_path, historical, live, themes)
    opportunities = build_opportunities(themes, historical, live)

    hist_ids = {r.record_id for r in historical}
    live_ids = {r.record_id for r in live}
    allowed = _approved_id_set(hist_ids, live_ids)
    _validate_ids(opportunities, allowed)

    ranked = sum(1 for o in opportunities if o.get("ranked"))
    unranked = len(opportunities) - ranked

    return {
        "taxonomy_version": TAXONOMY_VERSION,
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "meta": {
            "live_n": metrics["coverage"]["live_n"],
            "historical_n": metrics["coverage"]["historical_n"],
            "synthetic_n": metrics["coverage"]["synthetic_n"],
            "partial_n": metrics["coverage"]["partial_n"],
            "themes": len(themes),
            "opportunities_ranked": ranked,
            "opportunities_unranked": unranked,
            "data_sources": {
                # Public labels only — never absolute local paths in shipped JSON.
                "database": "private/runs.sqlite",
                "evidence_json": "web/app/evidence.json" if evidence_json_path else None,
            },
            "warnings": [
                "Unknown settlement timing excluded from known-time percentages.",
                "Do not treat complaint share as Google Pay settlement rate.",
                "Pilot live sample is not representative of full candidate pool.",
            ],
        },
        "themes": _theme_rows(themes),
        "metrics": metrics,
        "opportunities": opportunities,
        "records": _record_ref_rows(historical, live, theme_map),
    }


def _report_sections(payload: dict[str, Any]) -> dict[str, str]:
    meta = payload["meta"]
    funnel = payload["metrics"]["funnel"]
    lines_funnel = [
        "# Insights Report • Phase 5 synthesis",
        "",
        f"**Generated:** {payload['generated_at']}",
        f"**Taxonomy:** {payload['taxonomy_version']}",
        "",
        "## Coverage",
        "",
        f"- Historical evidence rows: **{meta['historical_n']}**",
        f"- Live AI (reportable pilot): **{meta['live_n']}**",
        f"- Synthetic live: **{meta['synthetic_n']}**",
        f"- Partial live codings: **{meta['partial_n']}**",
        f"- Theme clusters: **{meta['themes']}**",
        f"- Opportunities ranked / unranked: **{meta['opportunities_ranked']}** / **{meta['opportunities_unranked']}**",
        "",
        "## Funnel (local DB)",
        "",
        f"- Imported records: {funnel['imported_records']}",
        f"- Historical candidates: {funnel['historical_candidates']}",
        f"- Approved for inference: {funnel['approved_for_inference']}",
        f"- With live analysis (deduped): {funnel['with_live_analysis']}",
        "",
    ]
    lines_themes = ["## Theme taxonomy", ""]
    for t in payload["themes"]:
        lines_themes.append(
            f"- **{t['theme_id']}** {t['canonical_label']} "
            f"(n={len(t['supporting_ids'])}, historical={len(t['historical_ids'])}, live={len(t['live_ids'])})"
        )
    lines_themes.append("")

    lines_opps = ["## Opportunities (ranked first)", ""]
    for opp in payload["opportunities"]:
        rank_label = (
            f"index={opp['priority_index']}" if opp.get("ranked") else "unranked"
        )
        lines_opps.append(f"### {opp['opportunity_id']} — {opp['title']} ({rank_label})")
        lines_opps.append(f"- Observation: {opp['observation']}")
        lines_opps.append(f"- Hypothesis: {opp['hypothesis']}")
        lines_opps.append(f"- Supporting IDs: {', '.join(opp['supporting_ids'][:12])}")
        if opp.get("opposing_ids"):
            lines_opps.append(f"- Opposing / counter IDs: {', '.join(opp['opposing_ids'])}")
        lines_opps.append(f"- Falsifying question: {opp['falsifying_question']}")
        lines_opps.append("")

    lines_warn = [
        "## Limitations",
        "",
        *[f"- {w}" for w in meta.get("warnings", [])],
        "",
        "_No raw private feedback text is included in this export._",
        "",
    ]
    return {
        "header": "\n".join(lines_funnel),
        "themes": "\n".join(lines_themes),
        "opportunities": "\n".join(lines_opps),
        "limitations": "\n".join(lines_warn),
    }


def publish_insights(
    db_path: str | Path,
    evidence_json_path: str | Path | None,
    out_json: str | Path,
    out_report_md: str | Path | None = None,
) -> dict[str, Any]:
    payload = build_insights_payload(db_path, evidence_json_path)
    out_json = Path(out_json)
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    sections = _report_sections(payload)
    full_report = "\n".join(
        [sections["header"], sections["themes"], sections["opportunities"], sections["limitations"]]
    )
    if out_report_md:
        Path(out_report_md).write_text(full_report, encoding="utf-8")
    return {
        "ok": True,
        "out_json": str(out_json),
        "out_report": str(out_report_md) if out_report_md else None,
        "meta": payload["meta"],
        "sections": sections,
    }