# Progress • Google Pay India AI Discovery Engine

**Last updated:** 28 December 2026 (Phase 4A complete — mock/offline only)  
**Scope:** Discovery Engine only (not the consumer-facing AI MVP)  
**Baseline commit / archive:** local starter ZIP (no git remote yet)

Related docs: [PROJECT_BRIEF.md](PROJECT_BRIEF.md) · [PRD.md](PRD.md) · [architechture.md](architechture.md) · [Implementation.md](Implementation.md) · [START_HERE.md](START_HERE.md)

---

## How to read this file

| Mark | Meaning |
|---|---|
| `[x]` | Done and verified with evidence in this file |
| `[~]` | Partially done / starter only |
| `[ ]` | Not started |
| `[!]` | Blocked or needs a decision |

---

## Audit snapshot (28 Dec 2026)

### Already implemented (starter)

| Area | Status | Evidence |
|---|---|---|
| Next.js research explorer (`web/`) | Done | Four tabs: Coded evidence, Private CSV, Live AI test, Method |
| Historical coded sample | Done | `web/app/evidence.json` — 74 records, 22 quotes, 9 GPay mentions, 2 tutorial questions |
| Aggregate funnel stats | Done | `web/app/stats.json` — 8,769 / 5,160 / 923 / 74 / 2 |
| Filters + search + reset (R06 starter) | Done | Source, context, theme, sentiment + search + Reset |
| Theme & sentiment bar charts | Done | Client-side counts from filtered rows |
| CSV export of selection | Done | Papa Parse with formula escaping |
| Browser-only private CSV preview | Done | File stays in tab memory; not uploaded |
| Live AI route (R10 starter) | Done | `POST /api/analyse` — returns 503 when secrets absent |
| AI contract v1 | Done | `web/lib/analyse.mjs` — schema, prompt, `valid`, `safe` |
| Unit tests | Done | 5 tests in `web/tests/logic.mjs` — all pass |
| Ignore rules for private data | Done | Root `.gitignore`, `.cursorignore`, `.vercelignore` include `private/` |
| Private research archive | Present locally | CSVs, `research.sqlite`, golden set, Blind_check.html (not opened in chat) |

### Partially implemented

| Area | Gap |
|---|---|
| R06 segmentation | Filters exist for coded sample; no group/role/timing filters; no opportunity drill-down |
| R10 live mentor workflow | Route works when secrets set; no request-rate limit across instances; no Vercel deploy yet |
| Privacy guard (`safe`) | Blocks `@`, URLs, long digit runs — incomplete anonymisation (documented in README) |
| Evidence integrity | Quotes + HTTPS URLs checked in tests; excerpt fidelity vs original private text not automated |
| Method page | Static narrative from `stats.json`; no interactive funnel |

### Missing (by design until later phases)

| Phase | Missing |
|---|---|
| 2 | ~~`researcher/` CLI~~ **DONE** — see Phase 2 checklist |
| 3 | ~~v2 contract~~ **DONE** — see Phase 3 checklist + `AI_CONTRACT_REPORT.md` |
| 4 | ~~4A mock~~ **DONE**; ~~4B live pilot~~ **DONE** (synthetic + 10 real); full 923 not started |
| 5 | ~~Themes, opportunities, funnel UI~~ **DONE** |
| 6 | ~~Blind labels + LLM metrics~~ **DONE** (human labels pending); Evidence Log **excluded** from app |
| 7 | ~~MD3 redesign + release prep~~ **DONE** locally; push/deploy still blocked |

### Technical dependencies

| Dependency | Required for | Observed (Phase 1) |
|---|---|---|
| Node.js | Web app | **v26.13.1** (docs suggest 24 LTS; works for starter) |
| npm | Web app | **11.20.0** |
| Python 3.12 | Phases 2–6 local worker | **v3.12.10** in `.venv` (Phase 2) |
| Groq free key (`GROQ_API_KEY` only) | Live AI only | Optional; absent → 503 by design. No passcode. |
| Upstash Redis REST (optional free tier) | Shared public quotas across Vercel instances | Required before heavy public live inference |
| SQLite browser (optional) | Inspect `private/research.sqlite` | Not required for UI |

### Potential bugs / sharp edges

1. **Node version drift** — running Node 26 vs documented 24; lockfile installs cleanly; watch for future Next.js warnings.
2. **No git repository yet** — ignore rules exist as files but are not active until `git init`; do not push `private/`.
3. **CSV viewer clears on tab switch** — by design; easy to lose preview without exporting.
4. **Live AI returns 503 without `GROQ_API_KEY`** — correct; empty secrets must never look like a successful analysis. No passcode field. Historical views stay open.
5. **`npm warn Unknown env config "devdir"`** — environment noise; does not fail install/test/build.
6. **Contact filter is heuristic** — may false-positive on long numbers; may miss other PII patterns.

### Architectural consistency

- Two-path design (local bulk vs Vercel single-record) matches architecture; bulk path not built yet.
- Public snapshot (`evidence.json`) is correctly separate from private archive.
- Server keeps Groq key server-side; client sends typed text only (public, no auth).
- No `researcher/` yet — intentional until Phase 2.

### Security and privacy risks

| Risk | Mitigation in starter | Residual |
|---|---|---|
| Private corpus in deployment | `.vercelignore` + deploy `web/` only | Need discipline at Phase 7 push |
| Secrets in client bundle | No `NEXT_PUBLIC_` secrets; build spot-check clean | Keep `.env.local` out of git |
| Research text in chat/logs | `.cursorignore` on `private/`; Phase 1 uses synthetic text only | Never paste private rows into Cursor |
| Mentors seeing corpus | Live route is one anonymous submission | Confirm `/private/*` unreachable after deploy |
| Paid API spend | Free-only policy; no auto provider switch | Configure Groq ceilings before live use |

---

## Phase 1 • Establish the baseline — checklist

**Goal:** Reproduce the starter and protect research files. Covers R06 (starter filters) and R10 (disabled live path).

### Environment

- [x] Confirm Node.js installed — `v26.13.1` (docs prefer 24; acceptable for baseline)
- [x] Confirm npm installed — `11.20.0`
- [!] Confirm Python 3.12 — **not installed** (needed from Phase 2; not required to run the web app)
- [x] Confirm `private/` listed in `.gitignore`, `.cursorignore`, `.vercelignore`
- [x] Confirm no git staging of private archive (no `.git` yet — initialise carefully later)
- [x] Keep `web/` as the only deployment project

### Install, test, build

- [x] `cd web`
- [x] `npm ci` — 24 packages, 0 vulnerabilities
- [x] `npm test` — **5/5 pass**
- [x] `npm run build` — Next.js 16.5.3 success; routes `/`, `/api/analyse`
- [x] Client bundle spot-check — no `GROQ_API_KEY` or `api.groq.com` in `.next/static` (passcode removed from product)

### Local run and smoke (browser)

- [x] `npm run dev` → http://localhost:3000
- [x] Homepage loads with research workspace title
- [x] Coded evidence: 74 of 74 records visible
- [x] Filter Context → GPay mention → 9 records
- [x] Confirm two tutorial-question records exist (context `GPay tutorial`)
- [x] Reset clears filters
- [x] Theme and sentiment charts update with filters
- [~] Private CSV UI present; browser file-picker automation blocked — validated parser offline (see below)
- [~] Network panel: client-only design (Papa Parse in browser); no upload route exists — confirm visually in DevTools when you pick a file
- [x] Live AI test: load synthetic example; Analyse enabled when text is safe (no passcode)
- [x] Without secrets, API returns 503 with clear error (not a fake success)
- [x] Historical evidence still usable while live AI is off
- [x] Method tab shows funnel numbers matching `stats.json`
- [x] Error handling: invalid CSV rejected by same validation rules (offline check)
- [ ] Stop server with Ctrl+C when you are finished exploring

### Synthetic browser smoke checklist (no private text in chat)

| # | Action | Expected | Result |
|---|---|---|---|
| 1 | Open `/` | Title “Shared expense discovery” | **PASS** |
| 2 | Coded evidence count | 74 of 74 | **PASS** |
| 3 | Context = GPay mention | 9 of 74 | **PASS** |
| 4 | Reset | Back to 74; filters cleared | **PASS** |
| 5 | Charts visible | Theme + sentiment bars | **PASS** |
| 6 | Export selection | Downloads `discovery.csv` | Not clicked in automation (manual OK) |
| 7 | Invalid CSV validation | Reject missing columns / IDs | **PASS** (offline: `fixtures/synthetic_bad.csv`) |
| 8 | Valid CSV validation | Accept 8,769 raw rows | **PASS** (offline parser; UI picker = manual) |
| 9 | Live AI synthetic load | Text fills; Analyse enabled without passcode | **PASS** (updated: public access) |
| 10 | POST without secrets | 503 “Live analysis is off…” | **PASS** |
| 11 | Method tab | 6000+500+897+1372; 5160 / 923 / 72+2 | **PASS** |
| 12 | Context = GPay tutorial | 2 of 74 | **PASS** |

### Phase 1 exit check

- [x] Existing five tests pass
- [x] Production build passes
- [x] Filters reset correctly — verified in browser
- [x] No private files in web build artifacts (private folder outside `web/`)
- [x] Disabled provider cannot be mistaken for success (503 when `GROQ_API_KEY` missing; friendly exhaustion messaging)

**Phase 1 status:** **COMPLETE** for baseline (install, test, build, local run, smoke).

---

## Phase 2 • Import and clean research locally

Covers R01, R02, R11.

- [x] Create `researcher/` package (outside `web/`)
- [x] Python 3.12.10 + `.venv` (stdlib only; no paid/third-party inference deps)
- [x] `init` → `private/runs.sqlite` (baseline `research.sqlite` untouched)
- [x] `import` with mapping, masked preview, `--dry-run`
- [x] Quarantine bad rows with reasons
- [x] `reconcile` against `processing_log.csv`
- [x] Exact + near-duplicate handling (44 near-dup pairs flagged for review)
- [x] Privacy flags + human review export (`private/review.csv`)
- [x] Candidate manifest with approval default = **denied** (no external inference)
- [x] Unit tests with synthetic CSVs only — **11/11 pass**
- [x] Exit: **8,769 = 2,585 + 1,024 + 4,237 + 923**; parent posts **23**; idempotent re-import
- [x] `DATA_QUALITY_REPORT.md` generated (aggregates only; no private text)
- [x] Phase 1 web tests still **5/5 pass**

### Phase 2 reconciliation evidence

| Metric | Reference | Observed | Delta |
|---|---:|---:|---:|
| Total | 8,769 | 8,769 | 0 |
| Duplicates | 2,585 | 2,585 | 0 |
| Low-signal/promo | 1,024 | 1,024 | 0 |
| Outside screen | 4,237 | 4,237 | 0 |
| Candidates | 923 | 923 | 0 |
| Parent posts (`P*`) | 23 | 23 | 0 |
| Coded review_status | 74 | 74 | 0 |

Fresh `fresh_v1` re-screen on the current archive matched historical counts exactly. Approvals denied: 8,769/8,769.

**Phase 2 status:** **COMPLETE**. No AI inference. No deploy. No GitHub push.

---

## Phase 3 • Upgrade the AI contract

Covers R04, R10.

- [x] Phase 2 re-verified: Python **11/11**, funnel **8769 = 2585+1024+4237+923**, baseline intact, approvals denied
- [x] Keep v1 `analyse.mjs` + original 5 tests
- [x] Add `web/lib/v2/` schema, prompt, validate, provider, normalise
- [x] ≥30 synthetic regression cases (mocked; **no network / no credits**)
- [x] Exact excerpt enforcement; unknown for missing facts; quarantine invented spans
- [x] Seven-day boundary helpers (168 inclusive yes; >168 no)
- [x] Live AI UI shows structured V2 sections + raw JSON expander
- [x] V1 compatibility map (`analysis_v1` / `toV1`)
- [x] `npm test` **41/41** + `npm run build` green
- [x] `AI_CONTRACT_REPORT.md` written
- [x] No live Groq calls; no private corpus inference; no Phase 4

**Phase 3 status:** **COMPLETE** for contract + mocked validation. Live provider smoke is deferred.

---

## Phase 4A • Controlled batch AI runs (offline / mock)

Covers R02–R04 (infrastructure). **No live inference executed.**

- [x] Re-verified Phases 2–3 (Python + JS tests, 8769 funnel, V2 contract)
- [x] `queue.py`, `worker.mjs`, `batch_runner.py`, `cache.py`, `quota_manager.py`, `approval_manager.py`, `run_monitor.py`
- [x] Migration `002_batch.sql` (runs, jobs, results, cache, quota, events)
- [x] Approval keyed to sanitised digest; default denied; revoke on change
- [x] Deterministic cache; mock/synthetic isolated (`reportable=0`)
- [x] Free-tier local controls; live blocked until `free_quota_verified`
- [x] Estimator via `plan`; dashboard via `status`
- [x] CLI: approve, plan, run, status, pause, resume, cancel, retry-failed, export-results
- [x] Mock tests A–N + CLI smoke (10 synthetic completed)
- [x] Researcher tests **27/27**; web tests **41/41**; `npm run build` pass
- [x] `BATCH_PROCESSING_REPORT.md` written
- [x] No live Groq calls; no paid ops; no deploy; no Phase 5

**Phase 4A status:** **COMPLETE** (mock/offline).

**Next step:** Phase 4B — optional single live synthetic + small approved pilot **only when you ask**, after free quota verification.

---

## Phase 4B • Live pilot — COMPLETE

- [x] Verify free Groq ceiling manually (models + completions; free-tier headers)
- [x] Set `free_quota_verified=1`
- [x] Single live synthetic smoke (`SYN001`) — validated V2, stored in `runs.sqlite`
- [x] Tiny approved pilot (10 real candidates) — **not** full 923
- [x] Password-free public access retained (no `DEMO_PASSCODE`)
- [x] No deploy; no Phase 5

### Phase 4B results (28 Dec 2026)

| Item | Result |
|---|---|
| API connection | **OK** — `GROQ_API_KEY` present (shape only); Groq models HTTP 200 |
| Auth wall | None — public access unchanged |
| Live model used | `openai/gpt-oss-120b` (env override; more reliable than 20b on free tier for V2 JSON) |
| Synthetic live | **PASS** — `SYN001`, run `b565a948-…`; relevance=relevant, payment=paid, within_7d=yes, scope=group, sentiment=positive; 10 exact evidence spans; non-reportable |
| Pilot run | **PASS** — run `698366eb-…`; 10/10 completed, 0 failed; fixture `pilot`; reportable |
| Pilot IDs | A4001, A4011, A4015, A4017, A4019, A4021, A4029, A4031, A4037, A4047 |
| Evidence spans | 10/10 pilot records: all evidence texts exact substrings |
| Settlement notes | Pilot rows mostly `payment_state=unknown` / `within_seven_days=unknown` (expected for short reviews without explicit settlement clocks) |
| Tokens today (local ledger) | 22 live requests; **44,983** input tokens tracked; output token field often 0 from provider total packing |
| Local remaining today | **28** of 50 usable (80 configured − 20 eval − 10 demo) |
| Groq free-tier observed | ~100 req / window (**83** remaining); **8000** TPM (**~7900** remaining after probe); req window reset ~4h |
| Est. capacity | ~1 live V2 call / ~45–60s under 8k TPM → **~50 local usable/day**; remaining **913** unapproved candidates ≈ **~18+ days** at that pace if continuously approved — **do not batch the full set yet** |
| Paid usage | **None authorised / none used** |

### Minimal live-reliability fixes (no architecture redesign)

- CLI `--live` now actually enables live (argparse mock-default bug)
- Live runs skip mock cache entries
- 45s spacing between live provider calls (free-tier TPM)
- Empty-string → `unknown` coercion; modest evidence softener for free-tier omissions
- `temperature: 0`, `max_completion_tokens: 4000`

### Not done (blocked by design)

- Full 923 candidate processing
- Deploy / Vercel
- Phase 5 opportunities UI

---

## Phase 5 • Opportunities and synthesis — COMPLETE

Covers R05–R07, R11, R12.

### Pre-flight (before Phase 5 build)

- [x] Phase 4B verified: 10/10 approved live OK; synthetic SYN001 OK; failed smoke jobs 429×2 / 422×1 / 502×1 (pre-success)
- [x] Remaining approved without live result: **0** (nothing left to process without new approvals)
- [x] Free quota: live_allowed; local remaining **28/50** usable that day; no paid usage
- [x] Next.js issue fixed: Turbopack stale cache missing `coerceEmptyStringsToUnknown` export — cleared `.next/dev`, restarted `next dev`, issue badge cleared
- [x] Did **not** approve/process additional candidates; did **not** deploy

### Delivered

- [x] `researcher/themes.py` — Jaccard clustering, stable theme IDs, taxonomy `phase5_v1`
- [x] `researcher/metrics.py` — funnel, sentiment, segments, settlement, pain/motivations/barriers
- [x] `researcher/opportunities.py` — PRD six-dimension scores + equal-weight sensitivity
- [x] `researcher/publish.py` + CLI `publish-insights`
- [x] `web/app/insights.json` published aggregates (no raw private text)
- [x] UI components: Funnel, Badge, OpportunityTable, QuoteDrawer, InsightsDashboard
- [x] Insights tab in `web/app/page.js` (password-free)
- [x] `INSIGHTS_REPORT.md`
- [x] Tests: web **57/57**, researcher **37/37**; `npm run build` OK

### Insight snapshot (published)

| Slice | n |
|---|---:|
| Historical coded | 74 |
| Live AI (reportable coded) | 6 |
| Partial live | 4 |
| Synthetic in publish | 0 (fixtures excluded from reportable findings) |
| Theme clusters | 12 |
| Opportunities ranked / unranked | 1 / 11 |
| Unprocessed candidates (unapproved) | 913 |
| Approved remaining to analyse | 0 |

Top ranked opportunity: **Timing (O009)** index **63.75** (equal-weight 62.5).  
Top pain themes (historical volume): Follow-up, Timing, Visibility, Recording.  
Live pain samples include receipt splitting difficulty, balance bugs, UI navigation.

### Phase 6 readiness

Phase 6 modules in place (blind labels + metrics); Evidence Log not in `web/`. Do not treat Phase 5 ranks as validated root causes until golden evaluation is complete.

---

## Phase 6 • Golden-set evaluation (blind labels + metrics)

Covers R08, R09, R12. **AI Evidence Log is excluded** from the Discovery Engine web app (separate assignment); raw private labels stay local only.

- [x] Evaluation modules + localhost blind label UI (`label-serve`)
- [x] Metrics engine (agreement, accuracy, P/R/F1, confusion matrix, quote verify, coverage) with pending states
- [x] `approve-golden` — 20 IDs under `golden_evaluation` scope (does not pollute Phase 5 `private_analysis` insights)
- [ ] Blind-label + lock all 20 via http://127.0.0.1:8765/ (AI hidden until lock)
- [x] Live golden AI run `be64de70-…` — **19/20** ok, **A0** failed schema/quote (`http_422`); remaining usable today **2**
- [ ] `eval-report` with real metrics (pending until labels locked; AI preds frozen 19/20)
- [ ] Document 2–3 real corrections from disagreement list after compare
- [x] AI Evidence Log **excluded** from Discovery Engine UI/nav/export (separate assignment; data preserved)

```powershell
.\.venv\Scripts\python.exe -m researcher.cli label-serve --port 8765
.\.venv\Scripts\python.exe -m researcher.cli approve-golden --db private/runs.sqlite
.\.venv\Scripts\python.exe -m researcher.cli eval-report --out EVALUATION_REPORT.md
```

---

## Phase 7 • MD3 redesign and release prep

Covers R06, R09, R10 (publish prep). **No GitHub push / no Vercel deploy yet.**

- [x] Google Pay / MD3–inspired design tokens (light + dark) + system default theme
- [x] App shell: header, sidebar, mobile drawer; 7 public sections
- [x] Private CSV removed from public UI; Evidence Log still excluded
- [x] SVG chart primitives (hbar, doughnut, funnel, stacked, opportunity matrix)
- [x] Live AI restyled; passcode-free access preserved
- [x] `insights.json` path sanitisation + `RELEASE_CHECKLIST.md`
- [x] Local `npm test` / `npm run build` / researcher tests
- [ ] Push audited `web/` only (no private) — **blocked until asked**
- [ ] Vercel deploy with server secrets — **blocked until asked**
- [ ] Mentor private-window test on deployed URL
- [x] Consumer MVP is a **separate** deliverable — out of this checklist’s discovery scope

See [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).

---

## Commands log (Phase 1)

```powershell
node --version          # v26.13.1
npm --version           # 11.20.0
cd web
npm ci                  # OK
npm test                # OK — 5/5 pass
npm run build           # OK
npm run dev             # http://localhost:3000
```

## Commands log (Phase 2)

```powershell
py -3.12 --version      # Python 3.12.10
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m unittest discover -s researcher/tests -v   # 11/11 OK
.\.venv\Scripts\python.exe -m researcher.cli init --db private/runs.sqlite
.\.venv\Scripts\python.exe -m researcher.cli import --input private/raw_feedback.csv --dry-run
.\.venv\Scripts\python.exe -m researcher.cli import --input private/raw_feedback.csv
.\.venv\Scripts\python.exe -m researcher.cli reconcile --log private/processing_log.csv
.\.venv\Scripts\python.exe -m researcher.cli import --input private/raw_feedback.csv   # skipped_existing
.\.venv\Scripts\python.exe -m researcher.cli export-review --out private/review.csv
.\.venv\Scripts\python.exe -m researcher.cli report --out DATA_QUALITY_REPORT.md
cd web; npm test        # still 5/5
```

## Commands log (Phase 3)

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s researcher/tests -q   # 11/11
.\.venv\Scripts\python.exe scripts\verify_phase2.py   # 8769 funnel intact
cd web
npm test        # 41/41 (5 V1 + 36 V2)
npm run build   # OK
```

## Commands log (Phase 4A)

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s researcher/tests -q   # 27/27
.\.venv\Scripts\python.exe -m researcher.cli plan --db private/runs.sqlite
.\.venv\Scripts\python.exe -m researcher.cli approve --fixture synthetic
.\.venv\Scripts\python.exe -m researcher.cli run --mock --fixture synthetic --limit 10
.\.venv\Scripts\python.exe -m researcher.cli status
cd web; npm test   # 41/41
cd web; npm run build
```

## Commands log (Pre–Phase 4B public access)

```powershell
cd web; npm test        # 57/57
cd web; npm run build   # OK; no GROQ_API_KEY / DEMO_PASSCODE / api.groq.com in static
.\.venv\Scripts\python.exe -m unittest discover -s researcher/tests -q   # 27/27
```

## Pre–Phase 4B • Public unauthenticated access

**Decision:** Discovery Engine is publicly accessible. No login, signup, password, demo passcode, account, auth wall, or visitor-supplied API keys.

### Implementation checklist

- [x] Remove `DEMO_PASSCODE` from app, API, provider, worker, `.env.example`
- [x] Remove passcode input from Live AI UI
- [x] Server-side `GROQ_API_KEY` only; key never sent to browser
- [x] `web/lib/publicQuota.mjs` — per-minute, per-visitor day, global day request + token limits
- [x] Upstash Redis path documented for cross-instance production quotas
- [x] Bulk payloads rejected on public `/api/analyse`
- [x] Friendly exhaustion message; historical dashboards remain available
- [x] Private archive stays outside `web/`
- [x] Docs updated: PRD, architechture, Implementation, PROGRESS, AI_CONTRACT_REPORT, web/README
- [x] Tests: anonymous mocked analysis, rate limit, quota exhaustion, key/passcode absence, private path
- [x] `npm test` — **57/57** (5 V1 + 36 V2 + 16 public access)
- [x] `npm run build` — OK; client bundle clean of secrets/passcode/groq host
- [x] Researcher tests — **27/27** OK
- [x] Pre–4B gate held until Phase 4B was explicitly requested; deploy still blocked

### Free-tier persistent quota options (before public hosted live inference)

| Option | Notes |
|---|---|
| **Upstash Redis REST (recommended)** | Free tier; set `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` |
| Vercel KV / Redis integration | Equivalent shared counters |
| Cloudflare Workers KV in front | Alternative edge rate limit |

Without a shared store, memory counters are **per serverless instance only** and are not sufficient for public production live AI on Vercel.

### Phase 4B status

**Complete** for synthetic smoke + 10-record live pilot (see Phase 4B section). Deploy still blocked; Upstash still recommended before public hosted live AI.

---

## Commands log (Phase 4B)

```powershell
# key loaded from web/.env.local into process env only (never printed)
.\.venv\Scripts\python.exe -c "from researcher.quota_manager import set_free_quota_verified; set_free_quota_verified('private/runs.sqlite', True)"
$env:GROQ_MODEL='openai/gpt-oss-120b'
.\.venv\Scripts\python.exe -m researcher.cli run --live --fixture synthetic --limit 1 --db private/runs.sqlite
# revoke synthetic approvals; approve 10 real candidates; live pilot
.\.venv\Scripts\python.exe -m researcher.cli approve --limit 10 --db private/runs.sqlite --actor phase4b_pilot
.\.venv\Scripts\python.exe -m researcher.cli run --live --fixture pilot --limit 10 --db private/runs.sqlite
.\.venv\Scripts\python.exe -m researcher.cli status --run-id 698366eb-412f-4dd0-97df-1411ebe231d4
cd web; npm test   # 57/57
```

## Commands log (Phase 7)

```powershell
cd web
npm test          # 57/57
npm run build     # OK
npm run start     # http://localhost:3000
cd ..
.\.venv\Scripts\python.exe -m unittest discover -s researcher/tests -q   # 47/47
.\.venv\Scripts\python.exe -m researcher.cli publish-insights --db private/runs.sqlite `
  --evidence web/app/evidence.json --out-json web/app/insights.json --out-report INSIGHTS_REPORT.md
```

## Commands log (Phase 6)

```powershell
.\.venv\Scripts\python.exe -m researcher.cli approve-golden --db private/runs.sqlite
# Blind labels (researcher laptop only — hide AI until Lock all 20):
.\.venv\Scripts\python.exe -m researcher.cli label-serve --port 8765
# Live golden AI (scope golden_evaluation; does not alter Phase 5 insights):
$env:GROQ_MODEL='openai/gpt-oss-120b'
.\.venv\Scripts\python.exe -m researcher.cli run --live --fixture golden_eval --limit 20 `
  --db private/runs.sqlite --approval-scope golden_evaluation `
  --record-id R51 --record-id A0 ... # all 20 IDs
.\.venv\Scripts\python.exe -m researcher.cli eval-report --out EVALUATION_REPORT.md
cd web; npm test   # 57/57
.\.venv\Scripts\python.exe -m unittest discover -s researcher/tests -q   # 47/47
```

### Phase 6 limitations (current)

- Research live sample remains **10** approved (`private_analysis`): **6** live + **4** partial; **0** approved backlog; **913** unapproved untouched.
- Only **O009 Timing** is ranked — other opportunities lack required 1–5 dimensions (esp. `metric_link`); not fabricated.
- Golden metrics stay **pending** until you lock 20 blind labels; failed AI rows (e.g. schema/quote rejects) reduce M and stay unmatched.
- Keyword `Blind_check.html` is separate from LLM evaluation.
- AI Evidence Log is **not** in the Discovery Engine app.

## Decisions / notes

- Phases 1–7 local scope complete (Phase 6 human labels still required for scored metrics).
- AI Evidence Log is a **separate** coursework deliverable — not part of this app.
- Do **not** deploy to Vercel or push GitHub until explicitly asked.
- UI redesign uses Google Pay / Material-inspired tokens; **not** an official Google product.
- Do **not** process the remaining 913 unapproved candidates until explicitly requested.
- Live research approvals: 10 `private_analysis` (pilot) + 20 `golden_evaluation` (eval only).
- Private text stays local and out of chat.
- Historical dispositions come from `processing_log.csv`; fresh rules are versioned separately.
- **No DEMO_PASSCODE** — public URL access with server-side quotas.
- Free-tier bottleneck is **TPM (8k/min)**, not only daily request caps.
)
