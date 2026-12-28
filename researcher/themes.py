"""Theme taxonomy from live analyses and optional historical evidence snapshot."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from researcher.db import connect, fetchall

TAXONOMY_VERSION = "phase5_v1"
JACCARD_THRESHOLD = 0.5
_UNKNOWN = frozenset({"unknown", "none", "n/a", "na", "", "other"})


def _tokenize(text: str) -> set[str]:
    parts = re.findall(r"[a-z0-9]+", (text or "").lower())
    return {p for p in parts if len(p) > 1}


def jaccard(a: set[str], b: set[str]) -> float:
    if not a and not b:
        return 1.0
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union else 0.0


def _is_unknown(value: str | None) -> bool:
    return (value or "").strip().lower() in _UNKNOWN


def _short_span(analysis: dict[str, Any], field_names: tuple[str, ...]) -> str | None:
    items = analysis.get("evidence") if isinstance(analysis.get("evidence"), list) else []
    aliases = set()
    for fp in field_names:
        aliases.add(fp)
        aliases.add(fp.split(".")[-1])
    for item in items:
        if not isinstance(item, dict):
            continue
        f = str(item.get("field") or "").strip()
        if f in aliases:
            text = str(item.get("text") or "").strip()
            if text and len(text) <= 200:
                return text
    return None


@dataclass
class EvidenceRef:
    record_id: str
    badge: str  # historical | live | synthetic | partial
    primary_theme_label: str
    secondary_themes: list[str] = field(default_factory=list)
    unknowns: list[str] = field(default_factory=list)
    contradictory_notes: str = ""
    sentiment: str = "unknown"
    summary: str = ""
    quote: str = ""
    source: str = ""
    thread_id: str = ""
    analysis: dict[str, Any] | None = None
    evidence_spans: list[dict[str, str]] = field(default_factory=list)


@dataclass
class ThemeCluster:
    theme_id: str
    canonical_label: str
    member_labels: list[str]
    supporting_ids: list[str]
    historical_ids: list[str]
    live_ids: list[str]
    synthetic_ids: list[str]
    secondary_themes: list[str]
    contradictory_notes: list[str]
    merge_rationale: str

    @property
    def historical_n(self) -> int:
        return len(self.historical_ids)

    @property
    def live_n(self) -> int:
        return len(self.live_ids)

    @property
    def synthetic_n(self) -> int:
        return len(self.synthetic_ids)


def load_historical_evidence(evidence_json_path: str | Path) -> list[EvidenceRef]:
    path = Path(evidence_json_path)
    if not path.exists():
        return []
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        return []
    refs: list[EvidenceRef] = []
    for row in raw:
        if not isinstance(row, dict) or not row.get("id"):
            continue
        rid = str(row["id"])
        quote = str(row.get("quote") or "").strip()
        spans: list[dict[str, str]] = []
        if quote:
            spans.append({"field": "historical.quote", "text": quote[:200]})
        refs.append(
            EvidenceRef(
                record_id=rid,
                badge="historical",
                primary_theme_label=str(row.get("theme") or "unknown"),
                secondary_themes=[],
                sentiment=str(row.get("sentiment") or "unknown"),
                summary=str(row.get("summary") or "").strip(),
                quote=quote[:200],
                source=str(row.get("source") or "unknown"),
                evidence_spans=spans,
            )
        )
    return refs


def load_live_analyses(db_path: str | Path) -> list[EvidenceRef]:
    """Latest ok, non-mock analysis per record_id for explicitly approved records."""
    conn = connect(db_path, readonly=True)
    try:
        rows = fetchall(
            conn,
            """
            SELECT ar.record_id, ar.revision, ar.is_synthetic, ar.reportable,
                   ar.validated_json, r.origin, r.platform, r.thread_id
            FROM analysis_results ar
            INNER JOIN (
                SELECT record_id, MAX(analysis_id) AS mid
                FROM analysis_results
                WHERE validation_status = 'ok' AND is_mock = 0
                GROUP BY record_id
            ) latest ON ar.analysis_id = latest.mid
            JOIN records r ON r.record_id = ar.record_id AND r.revision = ar.revision
            JOIN approvals ap ON ap.record_id = ar.record_id AND ap.revision = ar.revision
              AND ap.approval_scope = 'private_analysis' AND ap.revoked_at IS NULL
            WHERE ap.status = 'approved'
            ORDER BY ar.record_id
            """,
        )
    finally:
        conn.close()

    refs: list[EvidenceRef] = []
    for row in rows:
        analysis = json.loads(row["validated_json"])
        disc = analysis.get("discovery") or {}
        primary = str(disc.get("primary_theme") or "unknown")
        secondary_raw = str(disc.get("secondary_themes") or "")
        secondary = [
            s.strip()
            for s in re.split(r"[;,|]", secondary_raw)
            if s.strip() and not _is_unknown(s.strip())
        ]
        review = analysis.get("review") or {}
        contradictory = str(review.get("contradictory_information") or "")
        if _is_unknown(contradictory):
            contradictory = ""

        unknowns: list[str] = []
        for section, fields in (
            ("discovery", ("primary_theme", "pain_points", "motivations")),
            ("settlement", ("within_seven_days", "payment_state")),
            ("context", ("role", "group_type")),
        ):
            block = analysis.get(section) or {}
            for fn in fields:
                val = str(block.get(fn) or "unknown")
                if _is_unknown(val):
                    unknowns.append(f"{section}.{fn}")

        is_synthetic = int(row["is_synthetic"]) == 1
        if is_synthetic:
            badge = "synthetic"
        elif _is_unknown(primary) or str(review.get("requires_human_review") or "").lower() == "yes":
            badge = "partial"
        else:
            badge = "live"

        spans: list[dict[str, str]] = []
        for item in analysis.get("evidence") or []:
            if not isinstance(item, dict):
                continue
            text = str(item.get("text") or "").strip()
            if text and len(text) <= 200:
                spans.append(
                    {
                        "field": str(item.get("field") or ""),
                        "text": text,
                    }
                )
        if not spans:
            span = _short_span(analysis, ("discovery.primary_theme", "discovery.pain_points"))
            if span:
                spans.append({"field": "discovery.primary_theme", "text": span})

        rel = analysis.get("relevance") or {}
        refs.append(
            EvidenceRef(
                record_id=str(row["record_id"]),
                badge=badge,
                primary_theme_label=primary,
                secondary_themes=secondary,
                unknowns=unknowns,
                contradictory_notes=contradictory,
                sentiment=str(disc.get("sentiment") or "unknown"),
                summary=str(rel.get("explanation") or "")[:300],
                source=str(row["origin"] or row["platform"] or "unknown"),
                thread_id=str(row["thread_id"] or ""),
                analysis=analysis,
                evidence_spans=spans[:5],
            )
        )
    return refs


def _cluster_labels(labels: list[str]) -> list[list[str]]:
    unique = []
    seen = set()
    for lbl in labels:
        key = lbl.strip().lower()
        if not key or _is_unknown(key):
            continue
        if key in seen:
            continue
        seen.add(key)
        unique.append(lbl.strip())

    clusters: list[list[str]] = []
    tokens = [_tokenize(l) for l in unique]
    used = [False] * len(unique)

    for i, lbl in enumerate(unique):
        if used[i]:
            continue
        group = [lbl]
        used[i] = True
        for j in range(i + 1, len(unique)):
            if used[j]:
                continue
            if jaccard(tokens[i], tokens[j]) >= JACCARD_THRESHOLD:
                group.append(unique[j])
                used[j] = True
        clusters.append(group)

    # Second pass: merge clusters whose canonical tokens overlap
    merged = True
    while merged:
        merged = False
        out: list[list[str]] = []
        taken = [False] * len(clusters)
        for i, ci in enumerate(clusters):
            if taken[i]:
                continue
            acc = list(ci)
            taken[i] = True
            ti = _tokenize(acc[0])
            for j in range(i + 1, len(clusters)):
                if taken[j]:
                    continue
                tj = _tokenize(clusters[j][0])
                if jaccard(ti, tj) >= JACCARD_THRESHOLD:
                    acc.extend(clusters[j])
                    taken[j] = True
                    merged = True
            out.append(acc)
        clusters = out

    clusters.sort(key=lambda c: c[0].lower())
    return clusters


def build_taxonomy(
    historical: list[EvidenceRef],
    live: list[EvidenceRef],
) -> tuple[list[ThemeCluster], dict[str, str]]:
    """Return theme clusters and record_id -> theme_id map."""
    label_to_ids: dict[str, list[str]] = {}

    def add(label: str, rid: str) -> None:
        if _is_unknown(label):
            return
        label_to_ids.setdefault(label.strip(), []).append(rid)

    for ref in historical:
        add(ref.primary_theme_label, ref.record_id)
    for ref in live:
        add(ref.primary_theme_label, ref.record_id)

    clusters_raw = _cluster_labels(list(label_to_ids.keys()))
    hist_ids = {r.record_id for r in historical}
    live_refs = {r.record_id: r for r in live}

    themes: list[ThemeCluster] = []
    rid_to_theme: dict[str, str] = {}

    for idx, group in enumerate(clusters_raw, start=1):
        tid = f"T{idx:03d}"
        canonical = min(group, key=lambda x: (len(x), x.lower()))
        supporting: list[str] = []
        for lbl in group:
            supporting.extend(label_to_ids.get(lbl, []))
        supporting = sorted(set(supporting))

        historical_ids = sorted(rid for rid in supporting if rid in hist_ids)
        live_ids = sorted(
            rid for rid in supporting if rid in live_refs and live_refs[rid].badge == "live"
        )
        synthetic_ids = sorted(
            rid for rid in supporting if rid in live_refs and live_refs[rid].badge == "synthetic"
        )
        partial_ids = sorted(
            rid for rid in supporting if rid in live_refs and live_refs[rid].badge == "partial"
        )
        if partial_ids:
            live_ids = sorted(set(live_ids + partial_ids))

        secondary: list[str] = []
        contradictory: list[str] = []
        for rid in supporting:
            ref = live_refs.get(rid)
            if ref:
                secondary.extend(ref.secondary_themes)
                if ref.contradictory_notes:
                    contradictory.append(f"{rid}: {ref.contradictory_notes[:200]}")
        secondary_sorted = sorted({s for s in secondary if s})

        rationale = (
            f"Merged {len(group)} label(s) at Jaccard>={JACCARD_THRESHOLD}: "
            + "; ".join(group)
            if len(group) > 1
            else f"Single label cluster: {canonical}"
        )

        themes.append(
            ThemeCluster(
                theme_id=tid,
                canonical_label=canonical,
                member_labels=sorted(group),
                supporting_ids=supporting,
                historical_ids=historical_ids,
                live_ids=live_ids,
                synthetic_ids=synthetic_ids,
                secondary_themes=secondary_sorted,
                contradictory_notes=contradictory,
                merge_rationale=rationale,
            )
        )
        for rid in supporting:
            rid_to_theme[rid] = tid

    return themes, rid_to_theme


def load_corpus(
    db_path: str | Path,
    evidence_json_path: str | Path | None = None,
) -> tuple[list[EvidenceRef], list[EvidenceRef], list[ThemeCluster], dict[str, str]]:
    historical = (
        load_historical_evidence(evidence_json_path) if evidence_json_path else []
    )
    live = load_live_analyses(db_path)
    themes, mapping = build_taxonomy(historical, live)
    return historical, live, themes, mapping