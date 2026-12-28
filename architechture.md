# Architecture • Google Pay India discovery engine

**Design v1.0 · 28 December 2026**  
[Requirements](PRD.md) · [Build sequence](Implementation.md) · [Starter setup](START_HERE.md)

## 1. System boundary

Use two execution paths. The researcher controls bulk jobs on a laptop. A mentor uses the Vercel application for approved examples and one new submission at a time. The paths share the coding contract. Only approved publication files cross from local storage into the web project.

```mermaid
flowchart TD
  A[Private source files] --> B[Local import and privacy review]
  B --> C[(Local SQLite)]
  C --> D[Resumable worker]
  D -->|Approved text| E[Groq]
  E --> F[Schema and evidence checks]
  F --> C
  C --> G[Human review and release export]
  G -->|Approved summaries| H[Next.js on Vercel]
  I[Mentor browser] --> H
  H --> J[Single record API]
  J -->|Anonymous input| E
  E --> K[Live result validation]
  K --> I
```

The diagram shows logical destinations. Both model responses return to their calling process. No provider callback writes to SQLite or sends content directly to a browser.

## 2. What exists and what to add

| Layer | Starter source | Planned change |
|---|---|---|
| User interface | web/app/page.js, layout.js, style.css | Extract shared filters and charts. Add source coverage, opportunity comparison and evidence drill-down |
| Historical data | web/app/evidence.json and stats.json | Version approved releases and keep the initial snapshot distinct |
| Live analysis | web/app/api/analyse/route.js | Keep the route stable. Add strict request limits, typed failures, abuse controls and versioned outputs |
| AI contract | web/lib/analyse.mjs | Preserve v1. Add v2 schema, prompt, deterministic validators and shared provider adapter |
| Local research | private/research.sqlite, CSVs, screening_rules.txt | Keep the original immutable. Create private/runs.sqlite for new work |
| Batch execution | Proposed researcher/ directory outside web | Python standard library for CSV, dates, SQLite and job orchestration. Node worker shares the app's AI contract |
| Evaluation | private/golden_set.csv, Blind_check.html | Blind relevance check remains separate from the new LLM evaluation |
| Tests | web/tests/logic.mjs | Add synthetic contract, pipeline, publication and deployment tests |

**Decision.** Keep a single model contract in JavaScript. The Python process invokes a local Node worker over standard input and output. Avoid coupling bulk runs to a browser tab or long HTTP request. Never use the public route to pass the private corpus.

## 3. Storage and trust boundaries

| Location | Allowed content | Lifetime |
|---|---|---|
| private/research.sqlite | Original tables raw_feedback, cleaned_feedback, relevant_feedback, coded and processing_log | Read-only baseline |
| private/runs.sqlite | New imports, approvals, queue state, classifications, adjudications and metrics | Local file backed up by the researcher |
| Browser memory | Local CSV preview or a live input and one response | Cleared on view change or reload. Export first |
| web/app | Approved summary records, selected public excerpts, source links and aggregates only | Versioned with deployment |
| Server environment | GROQ_API_KEY (required for live AI). Optional Upstash Redis REST URL/token and PUBLIC_MAX_* limits for cross-instance quotas | Local environment or Vercel project secrets |
| Optional Upstash Redis | Shared rate/quota counters across Vercel function instances | Free tier; required before heavy public live inference |
| Optional hosted PostgreSQL | Future multi-user run history with authenticated ownership | Deferred; not required for the public unauthenticated demo |

SQLite is the local file format and query engine. The starter website reads JSON and user-selected CSVs, not the SQLite file. CSV edits do not update SQLite. The production application must never depend on writes to a deployment filesystem. Vercel handles the Next.js frontend and public single-record route. Bulk inference stays on the researcher's local machine and never uses the public HTTP route for private corpus rows.

Ignore private files at repository, editor and deployment boundaries. Publish from web/ alone. Public JSON, links and browser bundles must be treated as downloadable. There is no login or demo passcode. Cost and abuse protection rely on the server-side key, rate/quota limits, input validation and privacy filters. Do not publish a raw private-archive text column behind a hidden control.

## 4. Data contracts

### Input and identity

The starter CSV has record_id, source, platform, feedback_text, source_url, rating, date, source_id, context and possible_truncation. Preserve string identifiers. An absent publication date stays null. A discussion title or crawl time cannot replace an expense entry timestamp.

Map external files to these columns. Require text plus provenance for real evidence. Generate a stable local ID from source and source-native ID when available. Otherwise use a deterministic file fingerprint and row number. Track revisions if the same native ID arrives with changed content. Never merge two records solely because the same issue appears in both.

### Proposed local tables

| Table | Primary key | Essential fields and constraints |
|---|---|---|
| imports | import_id | file fingerprint, mapping version, imported time, input count |
| records | record_id + revision | import_id, origin, thread_id, source_ref, text version, language, truncation flag |
| dispositions | event_id | record version, stage, decision, reason, duplicate_of, actor, timestamp |
| approvals | approval_id | record version, sanitised text digest, approval scope, reviewer, revoked_at |
| runs | run_id | dataset version, prompt and schema versions, model, settings, quota ceiling, status |
| jobs | run_id + record_id + revision | state, attempts, next_attempt, lease_until, cache key, usage and error code |
| analyses | analysis_id | job reference, validated JSON, model metadata, validation status, created time |
| judgements | judgement_id | analysis_id, previous value, corrected value, reason, reviewer and timestamp |
| human_labels | set_id + record_id + reviewer | answers, notes, locked_at. Exclude from inference queries |
| themes | taxonomy_version + theme_id | label, description, split or merge lineage |
| memberships | analysis_id + taxonomy_version + theme_id | primary flag, evidence span, stance |
| opportunities | opportunity_id + version | segment, outcome, alternatives, rationale, dimension scores and weights |
| support | opportunity version + analysis_id + stance | supporting or conflicting evidence |
| releases | release_id | approved IDs, checksums, coverage, review time and manifest |

Enable SQLite foreign keys for each connection. Use transactions for queue claims and result commits. A partial unique index permits one primary theme per analysis per taxonomy. Store source material separately from provider-ready views. Back up before migrations and test rollback with a disposable database.

### Shared AI contract

The public analyse route accepts a JSON object with text (optional contract version). It checks 8–1,200 characters, obvious contact patterns, rejects bulk payloads, and enforces server-side rate/quota limits. No passcode or visitor API key is accepted. Its result includes analysis, model, promptVersion, timestamp and tokens when available. The seven V1 analysis fields remain relevance, sentiment, settlement, within_seven_days, theme, observation and evidence for compatibility. V2 is the default nested contract.

For v2, construct the provider input from a strict allowlist. Send sanitised text and only necessary de-identified context. Attach the local record ID after validation. Provider output must use a closed JSON schema with each field required, nullable where applicable. Separate exact excerpts from interpretations.

| v2 field group | Required behaviour |
|---|---|
| relevance, evidence_type | relevant, irrelevant or uncertain. Distinguish experience, advice, request, tutorial, joke, documentation and unknown |
| context | product explicitly referenced, group type and size, role, expense category, currency and amount if stated |
| journey | creation motivation, expected action, actual action, payment channel, communication, trust concern and workaround |
| settlement | separate share or group scope, payment state, recording state, planned delay, elapsed hours and seven-day status |
| discovery | primary theme proposal, secondary themes, sentiment, impact description, unmet need, alternative explanation, missing facts |
| evidence | list of short exact spans with target fields. Unknown fields require no invented span |
| review | confidence category with reason, uncertainty flags and language |

Illustrative v2 output fragment for the synthetic input “I paid cash yesterday but the group still shows my share as open.”

```json
{
  "scope": "share",
  "payment_state": "paid_external",
  "recording_state": "open",
  "within_seven_days": "unknown",
  "evidence": [
    {"field": "payment_state", "text": "I paid cash yesterday"},
    {"field": "recording_state", "text": "the group still shows my share as open"}
  ]
}
```

A fragment is not a full API fixture. Validate the complete schema, exact spans against the input version, enums, types, lengths and logical invariants. A matching excerpt confirms text fidelity only. Human review still checks interpretation. Treat source content as untrusted data. No tool calls or instructions embedded in feedback may alter control flow.

### Timing rules

1. Distinguish purchase time, entry time, payment time and recording time. Do not substitute a post timestamp.
2. Use the latest required share closure as the expense closure time. An in-app payment closes at payment. External settlement closes at recorded confirmation.
3. Return yes for explicit group closure within 168 hours of entry. Return no for explicit later closure or a share known to remain open past the deadline. Otherwise return unknown.
4. Incomplete observation windows are excluded from a measured cohort. Unknown is retained in qualitative reporting. Flag ambiguous timezones and inconsistent event ordering.

## 5. Processing and failure recovery

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Held : Privacy or permission unclear
  Held --> Pending : Approved revision
  Pending --> Running : Lease claimed
  Running --> Completed : Valid output or cache hit
  Running --> Deferred : Transient failure
  Deferred --> Pending : Retry allowed
  Running --> Review : Invalid evidence
  Review --> Pending : New approved revision
  Running --> Failed : Retry limit
  Completed --> [*]
```

- Start in dry-run mode. Check approved inputs and account capacity before live inference. Use one record per call initially. A batch is a queue of individual jobs.
- Cache on the sanitised input, allowed context, language handling, prompt digest, schema version, model and settings. Check current permission before reuse. No sharing cached results across researchers.
- Use one local worker first. Never hold a database write lock during network I/O. Expired leases with unknown provider outcomes go to review before replay. A restart cannot guarantee that a provider did not bill a request sent just before a crash.
- Respect Retry-After when supplied, otherwise use bounded backoff with jitter. Cap transient tries at three. Pause on daily exhaustion, missing credentials or uncertain spend. No fallback to a paid model.
- Never silently truncate long evidence. Route oversized rows for reviewed splitting with parent IDs or hold them. Aggregate child spans under their parent in counts.
- Persist only validated outputs as usable evidence on the researcher machine. Store error codes and attempts separately. Keep logs free of raw visitor text, credentials and source URLs. Public Live AI responses stay in browser memory only — no persistent storage of public visitor feedback.

## 6. Live API and privacy

| Condition | Existing or proposed behaviour |
|---|---|
| POST /api/analyse with allowed text and code | Return validated analysis and provenance. No durable write |
| 400 / 413 | Invalid or oversized request. Limit actual bytes as well as declared length |
| 403 | Wrong demo code. Do not reveal secrets |
| 422 | Generated output failed validation. Exclude from reporting |
| 429 | Throttle or provider capacity reached. Show retry guidance |
| 502 / 503 | Provider unavailable or live analysis disabled. Leave historical exploration operational |

A production release adds server-side request limiting and a provider-side free usage ceiling. A process-local counter is insufficient across function instances. If a reliable cap is unavailable, restrict access to a supervised demo and disclose that limitation. Never prefix private settings with NEXT_PUBLIC_. Use separate test and production secrets. CSV exports must escape formula-like cells. Permit only reviewed HTTP(S) source links.

## 7. Analysis and publication

Group similar descriptions into provisional themes, inspect representative and outlying examples, then version the taxonomy. Support both expected categories and newly observed needs. Compare source-specific counts, distinct threads and group types. Never assume one post equals one independent user. Label small, unknown and mixed samples.

Compute frequency and evaluation metrics in code. AI may propose a theme or explanation. Every cited ID must exist in the approved set. For the proposed prioritisation weights in PRD.md, compute a 0–100 index as 100 × sum(weight × (score − 1) / 4) with weights expressed as fractions summing to one. Require all six scores, each 1–5, with rationale. Leave missing components unranked. Preserve the original ranking and sensitivity results.

A release exporter should generate approved evidence, aggregates, version metadata, validation outcomes and an exclusion summary. Verify joins, distinct counts, permissions and redactions before copying into web/. Restore the prior release manifest to roll back. Recheck links and access after any redeploy.

## 8. Verification surfaces

- Unit tests cover boundary times, text normalisation, masking, cache invalidation, logical contradictions, and scoring.
- Integration tests cover CSV → SQLite → mocked model → validated evidence → approved JSON with exact counts.
- Browser tests cover filter changes, reset, export parity, privacy isolation and live failures. A real provider smoke test is tracked separately.
- Deployment checks cover the public bundle, network requests, private path isolation, mentor access and rollback.

Useful references for implementation include [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs), [Vercel runtimes](https://vercel.com/docs/functions/runtimes), [SQLite files](https://www.sqlite.org/onefile.html), [Groq structured outputs](https://console.groq.com/docs/structured-outputs) and [account limits](https://console.groq.com/docs/rate-limits). Check the actual account before a live run.
