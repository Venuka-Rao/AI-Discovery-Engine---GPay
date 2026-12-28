# Batch Processing Report • Phase 4A

**Generated:** 28 December 2026  
**Mode:** Offline / mock only — **no live Groq calls, no API credits consumed**  
**Related:** [Implementation.md](Implementation.md) · [architechture.md](architechture.md) · [AI_CONTRACT_REPORT.md](AI_CONTRACT_REPORT.md) · [PROGRESS.md](PROGRESS.md)

---

## 1. Batch processing architecture

```text
approve (explicit) → plan (estimator) → run --mock
        │                                  │
        ▼                                  ▼
 private/runs.sqlite                 queue claim job
        │                                  │
        │                          Node worker.mjs (stdin/stdout)
        │                                  │
        │                          V2 validate + cache
        ▼                                  ▼
  approvals / jobs / results / quota_ledger / run_events
```

- **Python** owns queue leases, approvals, quota, caching, and CLI.
- **Node `researcher/worker.mjs`** runs the V2 contract offline (mock) or live (blocked until verified).
- Record IDs, URLs and labels stay in SQLite; the worker receives sanitised text only.
- Mock / synthetic results are stored with `reportable=0` so they cannot enter real research reports.

---

## 2. Database changes

Migration: `researcher/migrations/002_batch.sql` applied to `private/runs.sqlite`.

| Table | Purpose |
|---|---|
| `analysis_runs` | Run metadata (mode, status, prompt/schema/model versions) |
| `jobs` | Per-record queue states + leases + retries |
| `analysis_results` | Validated JSON outputs (mock/live flags, reportable flag) |
| `result_cache` | Deterministic cache by text+model+prompt+schema+settings |
| `quota_config` / `quota_ledger` | Local free-tier controls and daily counters |
| `run_events` / `approval_events` | Append-only audit trails |

**Baseline `private/research.sqlite` remains read-only and untouched.**

Job states: `pending`, `running`, `completed`, `cached`, `skipped`, `failed`, `deferred`, `review`, `privacy_hold`.

---

## 3. Queue management

- Transactional claim with lease + expired-lease recovery (crash safety).
- Pause / resume / cancel / retry-failed.
- Duplicate prevention via `UNIQUE(run_id, record_id, revision)` and cache reuse.
- Completed jobs survive restart; unchanged replay creates **zero** new provider calls.

---

## 4. Privacy controls

- Default approval status remains **denied**.
- Explicit `approve` required; text digest change invalidates prior approval.
- Sanitisation strips emails / URLs / long digit runs before worker handoff.
- Privacy holds block approval and live send.
- Never sends golden-set labels, historical classifications, source URLs, or credentials.
- Processing log export contains **no feedback text**.

---

## 5. Caching methodology

Cache key = SHA-256 of:

`sanitised_text_digest | model | prompt_version | schema_version | settings_digest`

- Same config → reuse validated output (`state=cached`).
- Prompt/model/schema/input change → new key (automatic invalidation).
- Mock cache entries remain marked `is_mock=1`, `is_synthetic=1`.

---

## 6. Free-tier quota management

Local configurable defaults (not guaranteed provider entitlements):

| Setting | Default |
|---|---:|
| Requests / day | 80 |
| Reserved for evaluation | 20 |
| Reserved for mentor demo | 10 |
| Usable daily requests | 50 |
| Max retries | 3 |

- Live mode blocked while `free_quota_verified=0`.
- Supports 429 / Retry-After / exponential backoff / pause + resume.
- Mock requests are tracked separately and **do not** consume live daily counters.
- No auto purchase, plan upgrade, or paid provider switching.

---

## 7. Processing estimation methodology

`plan` reports:

- **Actual:** totals, candidates (923), approved, privacy holds, mock/reportable completions, cache size  
- **Estimates:** requests if uncached, rough tokens (~120 in / ~700 out), days = ceil(uncached / usable_daily)  
- Estimates are clearly labelled and are **not** measured provider usage.

---

## 8. Mock test results

| Test | Scenario | Result |
|---|---|---|
| A | 10 synthetic | Pass |
| B | 50 synthetic | Pass |
| C | 100 synthetic | Pass |
| D | Interrupt + resume | Pass |
| E | Repeat → cache hits | Pass |
| F | Live quota blocked | Pass |
| G | HTTP 429 simulation | Pass |
| H | Malformed JSON | Pass |
| I | Invented quotes → review | Pass |
| J | Privacy-sensitive live refuse | Pass |
| K | Crash / expired lease recovery | Pass |
| L | Prompt version cache bust | Pass |
| M | Unapproved cannot run | Pass |
| N | Synthetic not reportable | Pass |

CLI smoke on project DB: mock run of **10** synthetic records completed at 100%.

---

## 9. Known limitations

1. Live Groq path is implemented but **disabled** until free quota is verified.  
2. Token estimates are rough heuristics.  
3. Researcher dashboard is CLI/`status` JSON (not a hosted web UI).  
4. Real research candidates (923) are **not** auto-approved.  
5. Synthetic fixtures were added into `runs.sqlite` for offline demos; they are labelled and non-reportable.

---

## 10. Instructions for live processing (Phase 4B only)

Do **not** run these until Phase 4B is requested:

1. Configure `GROQ_API_KEY` in a local env used only by the worker (never commit).  
2. Manually verify free-tier ceilings in the Groq console.  
3. Set local `free_quota_verified=1` only after that check.  
4. Explicitly approve a small sanitised pilot (not the full 923).  
5. Run with `--live` once, inspect one result, then expand carefully.

---

## 11. Exact commands for Phase 4B (preview)

```powershell
.\.venv\Scripts\python.exe -m researcher.cli plan --db private/runs.sqlite
.\.venv\Scripts\python.exe -m researcher.cli approve --limit 5 --db private/runs.sqlite
# only after free quota verified + secrets configured:
.\.venv\Scripts\python.exe -m researcher.cli run --live --limit 1 --db private/runs.sqlite
.\.venv\Scripts\python.exe -m researcher.cli status --db private/runs.sqlite
```

Phase 4A default remains:

```powershell
.\.venv\Scripts\python.exe -m researcher.cli approve --fixture synthetic
.\.venv\Scripts\python.exe -m researcher.cli run --mock --fixture synthetic --limit 10
.\.venv\Scripts\python.exe -m researcher.cli status
```
