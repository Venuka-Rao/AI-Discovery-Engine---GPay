# Data Quality Report • Google Pay Discovery Engine

**Generated:** 2026-12-28 10:46 UTC
**Database:** `C:/Users/TVe975/OneDrive - HP Inc/Learning/Product/Graduation Project/AI Discovery Engine/private/runs.sqlite`
**Scope:** Local processing only. No external API calls. No private feedback text included.

## Source-wise distribution

| Source | Records |
|---|---:|
| Google Play | 6,000 |
| YouTube | 1,372 |
| Reddit | 897 |
| App Store | 500 |
| **Total imported** | **8,769** |

- Successful import batches: 1
- Quarantined rows: 0
- Reddit parent posts (`P*`): 23

## Missing values

- Missing platform: 0
- Missing publication date: 1,872
- Truncation flags: 1

## Duplicate and screening statistics

### Historical reconciliation (`historical_v1` from processing_log.csv)

| Disposition | Count |
|---|---:|
| Exact duplicates | 2,585 |
| Low-information / promotional | 1,024 |
| Outside keyword screen | 4,237 |
| Potentially relevant candidates | 923 |
| Sum of dispositions | 8,769 |
| Cleaned (total − duplicates − low-signal) | 5,160 |

- Cleaning retention rate: **58.84%** (5,160 kept after duplicate/low-signal removal / 8,769)
- Candidate relevance rate (of cleaned): **17.89%** (923 / 5,160)

### Fresh rules (`fresh_v1` re-run on current archive text)

| Disposition | Count |
|---|---:|
| duplicate | 2,585 |
| low_signal | 1,024 |
| outside_screen | 4,237 |
| candidate | 923 |
| Near-duplicate pairs flagged for review | 44 |

Note: DATA_NOTES.md states earlier screening ran **before** masking. Fresh totals may therefore differ from historical totals. Differences are documented, not forced.

## Privacy flags

- Distinct records with hold severity: 0

| Flag | Severity | Count |
|---|---|---:|
| account_mention | info | 113 |
| truncation | info | 1 |

## Exclusion / quarantine reasons

No rows quarantined during import.

## Reconciliation results

- Run ID: `e1783354-a8fe-42bf-9050-92f06ae5bd89`
- Timestamp: 2026-12-28T10:46:42+00:00
- Totals: total=8769, duplicates=2585, low_signal=1024, outside=4237, candidates=923
- Join gaps: unmatched_raw=0, unmatched_log=0
- Parent posts: 23
- Notes: fresh_v1_counts=candidate:923,duplicate:2585,low_signal:1024,outside_screen:4237

### Comparison to historical reference (not used as processing input)

| Metric | Reference | Observed historical | Delta |
|---|---:|---:|---:|
| Total | 8,769 | 8,769 | 0 |
| Duplicates | 2,585 | 2,585 | 0 |
| Low-signal/promo | 1,024 | 1,024 | 0 |
| Cleaned | 5,160 | 5,160 | 0 |
| Outside screen | 4,237 | 4,237 | 0 |
| Candidates | 923 | 923 | 0 |

- Approvals defaulting to denied (no inference): 8,769

## Data quality risks

1. Public sources over-represent complaints; quiet settlements leave little trace.
2. Masking after the original screen can change fresh duplicate/keyword matches.
3. Privacy heuristics are incomplete; hold flags still need human review.
4. Missing dates prevent timing claims for many records.
5. Near-duplicate detection is approximate and may flag independent stories.
6. Keyword candidates are not adjudicated relevance labels.

## Recommendations

1. Use `historical_v1` dispositions for archival funnel reporting.
2. Review privacy-hold and near-duplicate queues before any inference approval.
3. Keep all approvals denied until an explicit Phase 4 approval step.
4. Include rejected samples from `export-review` in false-negative audits.
5. Do not treat candidate share as Google Pay's seven-day settlement rate.
6. Proceed to Phase 3 (AI contract) only after this report is accepted.

