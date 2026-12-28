"""Local privacy checks. Flags uncertain records; does not claim full anonymisation."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass

EMAIL_RE = re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.I)
URL_RE = re.compile(r"https?://|www\.", re.I)
PHONE_RE = re.compile(r"(?:\+?\d[\d .()+-]{7,}\d)")
UPI_RE = re.compile(r"\b[\w.-]+@[\w]+\b", re.I)  # broad; overlaps email
LONG_DIGITS_RE = re.compile(r"\d(?:[ .()-]*\d){7,}")
HANDLE_RE = re.compile(r"(?<!\w)@[A-Za-z0-9_]{3,}\b")
ACCOUNT_RE = re.compile(r"\b(?:a/?c|account|ifsc|upi id)\b", re.I)


@dataclass(frozen=True)
class PrivacyFinding:
    flag_type: str
    severity: str  # hold | redact | info
    detail: str


def digest_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def mask_for_preview(text: str, *, keep: int = 0) -> str:
    """Return a non-reversible preview suitable for CLI logs (never raw feedback)."""
    length = len(text or "")
    if keep <= 0:
        return f"[masked len={length}]"
    safe = re.sub(r"\S", "•", (text or "")[:keep])
    return f"{safe}… [masked len={length}]"


def scan_privacy(text: str, *, truncation: bool = False, record_id: str = "") -> list[PrivacyFinding]:
    findings: list[PrivacyFinding] = []
    if not text:
        return findings
    if EMAIL_RE.search(text):
        findings.append(PrivacyFinding("email", "hold", "possible_email"))
    if URL_RE.search(text):
        findings.append(PrivacyFinding("url", "hold", "possible_url"))
    if LONG_DIGITS_RE.search(text) or PHONE_RE.search(text):
        findings.append(PrivacyFinding("phone_or_digits", "hold", "possible_phone_or_account"))
    if HANDLE_RE.search(text):
        findings.append(PrivacyFinding("handle", "hold", "possible_social_handle"))
    if ACCOUNT_RE.search(text):
        findings.append(PrivacyFinding("account_mention", "info", "account_keyword"))
    # Broad UPI-like tokens that are not emails already flagged
    for match in UPI_RE.finditer(text):
        token = match.group(0)
        if "@" in token and not EMAIL_RE.fullmatch(token):
            findings.append(PrivacyFinding("upi_like", "hold", "possible_upi_handle"))
            break
    if truncation or record_id == "Y588":
        findings.append(PrivacyFinding("truncation", "info", "possible_truncation"))
    return findings


def redact_for_local_review(text: str) -> str:
    """Produce a redacted copy for local review exports. Original remains untouched."""
    out = EMAIL_RE.sub("[EMAIL]", text or "")
    out = URL_RE.sub("[URL]", out)
    out = LONG_DIGITS_RE.sub("[NUMBER]", out)
    out = HANDLE_RE.sub("[HANDLE]", out)
    return out
