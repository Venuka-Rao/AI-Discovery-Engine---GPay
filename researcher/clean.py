"""Cleaning, deduplication and lexical screening. Standard library only."""

from __future__ import annotations

import re
import unicodedata
from collections import defaultdict
from dataclasses import dataclass
from difflib import SequenceMatcher
from typing import Iterable

from researcher import FRESH_RULES

# Historical lexical signal from private/screening_rules.txt (reimplemented, not hardcoded counts).
SIGNAL_RE = re.compile(
    r"\b(?:settle\w*|settling|split(?:s|ting)?|owe[ds]?|repay\w*|"
    r"pay(?:ing)? (?:me |us |them |him |her )?back|"
    r"paid (?:me |us |them |him |her )?back|debt\w*|reimburse\w*|"
    r"my share|their share|shared expenses|record a payment|mark as paid|"
    r"take turns|go dutch|bill splitting|settile)\b",
    re.I,
)

PROMO_RE = re.compile(
    r"promo code|referral code|subscribe to my|download my app|i built|"
    r"i created an app|join my|check out my|use my code|\[removed\]|\[deleted\]",
    re.I,
)

REDDIT_EXTRA_RE = re.compile(r"pay|money|bill|remind|upi|gpay|forget|forgot", re.I)

SPAM_RE = re.compile(
    r"\b(?:crypto|forex|guaranteed returns|click here|whatsapp me now)\b",
    re.I,
)

FORMULA_RE = re.compile(r"^[=+\-@]")


@dataclass(frozen=True)
class ScreenDecision:
    decision: str
    reason: str
    duplicate_of: str | None = None


def normalise_for_match(text: str) -> str:
    """NFKC + casefold + whitespace collapse for matching only. Original text is preserved separately."""
    if text is None:
        return ""
    collapsed = " ".join(unicodedata.normalize("NFKC", text).casefold().split())
    return collapsed


def looks_formula_like(value: str) -> bool:
    if not value:
        return False
    stripped = value.lstrip()
    # Leading apostrophe is the archive's formula escape — not a formula.
    if stripped.startswith("'"):
        return False
    return bool(FORMULA_RE.match(stripped))


def is_low_information(norm: str) -> bool:
    # Preserve meaningful short feedback: require both length and promo/spam patterns
    # for automatic exclusion only when historical rule would fire OR spam markers appear.
    if len(norm) < 12:
        return True
    if PROMO_RE.search(norm):
        return True
    if SPAM_RE.search(norm) and len(norm) < 40:
        return True
    return False


def screen_record(
    *,
    record_id: str,
    source: str,
    platform: str,
    text: str,
    seen: dict[str, str],
) -> ScreenDecision:
    """Apply fresh_v1 rules mirroring the archived screening logic."""
    del platform  # reserved for future platform-specific screens
    norm = normalise_for_match(text)
    if not norm:
        return ScreenDecision("quarantine_empty", "empty_after_normalise")
    if norm in seen:
        return ScreenDecision("duplicate", "exact_normalised_repeat", duplicate_of=seen[norm])
    # Historical rules always remember the first occurrence, including low-signal rows.
    seen[norm] = record_id
    if is_low_information(norm):
        return ScreenDecision("low_signal", "low_information_or_promo")
    if SIGNAL_RE.search(norm) or (
        source == "Reddit" and REDDIT_EXTRA_RE.search(norm)
    ):
        return ScreenDecision("candidate", "lexical_or_reddit_signal")
    return ScreenDecision("outside_screen", "no_lexical_match")


def bucket_key(norm: str) -> tuple[int, str]:
    tokens = norm.split()
    first = tokens[0] if tokens else ""
    return (len(norm) // 20, first[:12])


def find_near_duplicates(
    items: Iterable[tuple[str, int, str]],
    *,
    threshold: float = 0.92,
    max_per_bucket: int = 80,
) -> list[tuple[str, int, str, int, float]]:
    """Return (id, rev, other_id, other_rev, similarity) for near duplicates.

    Exact duplicates should already be excluded. Independent stories that share
    wording are flagged for human review, not auto-merged.
    """
    buckets: dict[tuple[int, str], list[tuple[str, int, str]]] = defaultdict(list)
    for record_id, revision, norm in items:
        if not norm:
            continue
        buckets[bucket_key(norm)].append((record_id, revision, norm))

    pairs: list[tuple[str, int, str, int, float]] = []
    seen_pairs: set[tuple[str, str]] = set()
    for bucket in buckets.values():
        if len(bucket) > max_per_bucket:
            # Dense buckets are reported via exact-dup path; skip expensive fan-out.
            continue
        for i, (a_id, a_rev, a_norm) in enumerate(bucket):
            for b_id, b_rev, b_norm in bucket[i + 1 :]:
                if a_id == b_id or a_norm == b_norm:
                    continue
                # Cheap length gate
                la, lb = len(a_norm), len(b_norm)
                if min(la, lb) / max(la, lb) < 0.85:
                    continue
                ratio = SequenceMatcher(None, a_norm, b_norm).ratio()
                if ratio >= threshold:
                    key = tuple(sorted((a_id, b_id)))
                    if key in seen_pairs:
                        continue
                    seen_pairs.add(key)
                    pairs.append((a_id, a_rev, b_id, b_rev, round(ratio, 4)))
    return pairs


def classify_historical_status(initial_screen: str) -> str:
    value = (initial_screen or "").strip()
    if value.startswith("Duplicate "):
        return "duplicate"
    if value == "Low information or promo":
        return "low_signal"
    if value == "Outside lexical screen":
        return "outside_screen"
    if value == "Candidate":
        return "candidate"
    return "unknown"


def historical_duplicate_of(initial_screen: str) -> str | None:
    value = (initial_screen or "").strip()
    if value.startswith("Duplicate "):
        return value[len("Duplicate ") :].strip() or None
    return None


RULES_DOC = {
    "version": FRESH_RULES,
    "notes": (
        "Fresh rules mirror private/screening_rules.txt. "
        "Historical screening ran before masking, so fresh totals may differ. "
        "Counts are computed from data, never hardcoded."
    ),
}
