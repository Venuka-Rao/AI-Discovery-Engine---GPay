# AI Contract Report • Phase 3

**Generated:** 28 December 2026  
**Scope:** Discovery Engine V2 analysis contract (no live corpus inference)  
**Related:** [architechture.md](architechture.md) · [Implementation.md](Implementation.md) · [PROGRESS.md](PROGRESS.md)

---

## 1. AI architecture

Two contract versions share one Live AI route:

| Layer | Location | Role |
|---|---|---|
| V1 (preserved) | `web/lib/analyse.mjs` | Flat 7-field schema used by historical tests |
| V2 (new) | `web/lib/v2/*` | Nested research schema with evidence + metric rules |
| HTTP adapter | `web/app/api/analyse/route.js` | Public anonymous gate (no passcode), rate/quota, byte-size limit, bulk reject, V2 default, optional `version:"v1"` |
| Quota | `web/lib/publicQuota.mjs` | Per-visitor + global daily limits; memory locally; Upstash Redis across Vercel instances |
| UI | `web/app/page.js` Live tab | No login/passcode; structured V2 sections + expandable raw JSON; friendly exhaustion banner |

```text
Browser (anonymous text — no login / passcode / visitor API key)
        │
        ▼
POST /api/analyse  ──► publicQuota.allow ──► analyseV2()
        │                                       │
        │                                       ├─ buildProviderPayload (text only)
        │                                       ├─ Groq structured JSON (live only when GROQ_API_KEY set)
        │                                       └─ validateAnalysis (deterministic quarantine)
        ▼
Structured V2 result (+ analysis_v1 compatibility map)
Historical dashboards remain open when live quota is exhausted.
```

**Provider:** Groq OpenAI-compatible chat completions  
**Default model:** `openai/gpt-oss-20b` (override with `GROQ_MODEL`)  
**Access:** public unauthenticated single-record analysis; bulk remains researcher-local  
**Phase 3 status:** implementation + mocked tests only — **no live Groq calls executed**

---

## 2. System prompt design

File: `web/lib/v2/prompt.mjs` (`promptVersion` **2.0**)

Design choices:

- Roles the model as a qualitative researcher discovering the problem from **this** text only.
- States the **business metric** (7-day full settlement) without injecting a presumed root cause.
- Treats feedback as **untrusted data**; ignores embedded instructions.
- Requires inductive themes; forbids product solutions.
- Separates payment vs recording, share vs group, purchase vs entry, planned vs observed.
- Explicitly forbids inventing quotes, motives, financial situation, or competitor issues.

**Excluded from the prompt (on purpose):** historical 74 coded findings, golden-set answers, Phase 2 dispositions, opportunity hypotheses.

---

## 3. Context engineering decisions

| Decision | Rationale |
|---|---|
| Send only sanitised feedback (+ optional language/source hints) | Minimise leakage; no record IDs, labels, URLs in provider payload |
| Local record ID attached only after validation | Keeps provider output joinable without sending identifiers upstream |
| Translation stored separately from evidence | Preserve original spans; uncertain translations stay `none` |
| Mock path for automated tests | Zero network / zero credits in CI-style checks |
| Quarantine invalid outputs (HTTP 422) | Invented quotes never become reportable evidence |

---

## 4. Structured output schema

File: `web/lib/v2/schema.mjs` (`schemaVersion` **2.0**)

Top-level groups:

1. **relevance** — classification, explanation, evidence type, language, product, firsthand  
2. **context** — role, group type/size, relationship, expense category/amount/currency  
3. **journey** — motivation, expected/actual behaviour, initiation/completion, communication, payment method, workaround  
4. **settlement** — scope, payment/recording states, duration hours, within_seven_days, delay/quick reasons, deferment/external/partial/disputed flags  
5. **discovery** — pain points, motives, emotional/social/trust factors, barriers, unmet needs, themes, sentiment, severity, conservative hypothesis  
6. **evidence[]** — `{ field, text }` exact spans  
7. **review** — confidence, alternatives, missing/contradictory info, human-review flag, language note, translation  

Closed JSON Schema with `additionalProperties: false` for Groq strict structured outputs.

---

## 5. Validation rules

File: `web/lib/v2/validate.mjs`

Deterministic checks:

- Schema shape + required non-empty strings + enums  
- Every evidence `text` must be an **exact substring** of the input  
- Critical asserted fields (`payment_state`, definite `within_seven_days`, `scope` when metric claimed, relevance, primary theme) need covering evidence  
- `within_seven_days = yes` requires group-level closure logic: paid/paid_external, not partial, not disputed; external payments must be **recorded**  
- Numeric duration: **≤168 → yes**, **>168 → no** for full group closure helpers  
- Planned deferment / partial / missing entry time → **unknown** unless observed outcome supports otherwise  
- Invalid outputs are **quarantined** (`422`) and not returned as clean analysis  

V1 adapter (`toV1`) maps a valid V2 object to the legacy flat shape for exports.

---

## 6. Test results

| Suite | Result |
|---|---|
| V1 `tests/logic.mjs` | **5/5 pass** |
| V2 `tests/v2/contract.mjs` | **36/36 pass** (35 numbered scenarios + prompt hygiene) |
| Combined `npm test` | **41/41 pass** |
| Python Phase 2 `researcher/tests` | **11/11 pass** |
| `npm run build` | **pass** (Next.js 16.5.3) |
| Live Groq calls | **not executed** (by design) |

Synthetic coverage includes: success/failure/partial, intentional delay, social discomfort, external/unrecorded cash, informal adjustment, unequal split, contradiction, missing dates, invented evidence, sarcasm, Hindi/Hinglish/Tamil/Telugu/mixed, irrelevant review, prompt injection, 168h boundary, 168h+ε, API 502/429/malformed, one-share unknown metric, feature request, tutorial, dispute, live-disabled 503.

**These are engineering fixtures — not AI Evidence Log results and not golden-set scores.**

---

## 7. Known limitations

1. Live model quality is unverified until an authorised free Groq call is made (Phase 4+).  
2. Language detection is heuristic (script + romanisation cues), not a full MT system.  
3. Evidence requirements cover critical fields; secondary narrative fields rely on model honesty plus human review.  
4. Contact/`safe()` filter remains a simple heuristic (unchanged from V1).  
5. UI shows structured V2 sections but does not yet include opportunity ranking (Phase 5).  
6. No bulk inference over the 923 candidates yet (Phase 4).  

---

## 8. Remaining dependencies before Phase 4B

- Configure local `web/.env.local` with `GROQ_API_KEY` only (never commit). No passcode.  
- Optional: `GROQ_MODEL`, `PUBLIC_MAX_*`, and Upstash Redis REST secrets for shared production quotas.  
- Keep all research approvals **denied** until explicit Phase 4 approval workflow.  
- Reserve free quota for mentor demo + golden-set evaluation.  
- Do not process private corpus through the public live route. Bulk stays local.

---

## 9. Configuring the Groq API key (for later — not done yet)

1. Copy `web/.env.example` to `web/.env.local`.  
2. Set `GROQ_API_KEY` from a free Groq project.  
3. For production public live AI, set Upstash Redis free-tier secrets so quotas work across Vercel instances.  
4. Restart `npm run dev`.  
5. Use **synthetic** text first; confirm response shows `contractVersion: "v2"`.  
6. Remove the key / disable live AI when finished.  

No live Groq calls have been executed yet.
