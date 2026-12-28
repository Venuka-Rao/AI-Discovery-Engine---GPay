# Release checklist · Phase 7

**Status:** Local redesign + build verified. **Not pushed to GitHub. Not deployed to Vercel.**

## Executed locally (28 Dec 2026)

| Check | Result |
|---|---|
| `cd web && npm test` | **57/57** pass (mock/offline; no live Groq in CI) |
| `cd web && npm run build` | Production build OK (Next.js 16.5.3 webpack) |
| Researcher `unittest discover -s researcher/tests` | Run as part of Phase 7 QA |
| Password-free public access | No login / passcode / visitor API key |
| Private archive outside `web/` | Confirmed by `public_access` tests |
| `insights.json` path sanitisation | Relative labels only (`private/runs.sqlite`, `web/app/evidence.json`) |
| AI Evidence Log | Sanitised page + Methodology link: `/ai-evidence-log` (not a full product feature) |
| Theme: light / dark / system | Implemented with `localStorage` + `prefers-color-scheme` |
| Live AI route | `/api/analyse` unchanged; server-side key + quotas |

## Privacy review (published excerpts)

- [x] Ship only `web/app/evidence.json`, `stats.json`, `insights.json` (approved summaries / aggregates)
- [x] No raw private CSV, SQLite, or human golden labels in `web/`
- [x] External evidence links use `rel="noopener noreferrer"`
- [ ] Final human review of any newly added quote before public mentor share (none added in Phase 7 redesign)

## Environment (Vercel — when deploying)

| Variable | Required | Notes |
|---|---|---|
| `GROQ_API_KEY` | For live AI only | Server-only; never `NEXT_PUBLIC_` |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Recommended before public live AI | Cross-instance quotas |
| `PUBLIC_MAX_*` | Optional | See `web/.env.example` |

## Deployment steps (not executed)

1. Create a **private** GitHub repo containing **only** the contents of `web/` (lockfile + `package.json` at root).
2. Import in Vercel as Next.js; root = repository root.
3. Set secrets; deploy preview; private-window test of synthetic Live AI + historical dashboards.
4. Confirm `/private/`, SQLite, and researcher tools are unreachable.
5. Promote only after preview checks pass.

## Blockers / limitations

- Golden-set human labels still **unlocked** → evaluation metrics **pending** (`EVALUATION_REPORT.md`).
- Golden AI: **19/20** ok; **A0** failed schema/quote validation.
- Research live pilot remains **10** approved records (6 live + 4 partial); **913** candidates unapproved.
- Only **1** opportunity fully ranked (Timing O009); others intentionally unranked.
- In-memory public quotas are insufficient across multiple Vercel instances without Upstash.
- This UI is a **research prototype** inspired by Google Pay / Material Design — **not** an official Google product.

## Explicit non-goals for this checklist

- No GitHub push performed.
- No Vercel deploy performed.
- No consumer MVP.
- No AI Evidence Log inside the Discovery Engine app.
