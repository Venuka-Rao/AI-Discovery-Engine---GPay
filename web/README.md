# Shared expense discovery · Next.js

Node 24+. From this folder:

```powershell
npm ci
npm test
npm run build
npm run dev
```

This repository folder is the **web** deploy root only. Private research archives and the Python `researcher/` toolkit stay outside this package.

## Public access (no login)

The Discovery Engine is publicly accessible. Visitors do not sign up, log in, enter a passcode, or provide API keys. Anyone with the URL can explore published evidence and, when free quota remains, run single-record Live AI analysis.

Appearance: **Light**, **Dark**, or **System default** (first visit). Preference is stored in `localStorage` when available.

## Optional live AI

Copy `.env.example` to `.env.local`. Set **only** `GROQ_API_KEY` (server-side). Keep it out of Git and chat. Restart the server. Without the key the API returns 503 by design; historical dashboards stay usable.

Only submit anonymous material permitted for external processing. The server sends only the typed feedback and research instructions to Groq. Each click can consume free-tier quota.

### Cost and abuse protection

- Server-side Groq key (never `NEXT_PUBLIC_`)
- Per-visitor and global request/token limits (`PUBLIC_MAX_*`)
- Max input length and privacy filters
- Prompt-injection-resistant contract + structured output validation
- Bulk payloads rejected on the public route
- No persistent storage of public visitor feedback

**Production note:** In-memory counters only protect each serverless instance. For shared limits across Vercel instances, set Upstash Redis free-tier secrets (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) before enabling public live inference.

## Vercel (not automated)

1. Create a private GitHub repository containing **only** the contents of `web/` (this folder as repo root).
2. Import in Vercel → Next.js → Root Directory = repository root.
3. Configure `GROQ_API_KEY` and optional Upstash / `PUBLIC_MAX_*` in the Vercel project.
4. Deploy a preview, test in a private window (synthetic Live AI + Overview/Evidence), then promote.

Never prefix secrets with `NEXT_PUBLIC_`. Do not upload `private/`, SQLite files, or researcher labels.

Static JSON holds the historical sample and published insights. Session Live AI data stays in memory. Export before leaving. Bulk research processing remains a local researcher-side capability.

## Out of scope in this app

- AI Evidence Log (separate assignment)
- Private CSV bulk browsing and human labelling UIs
- Consumer-facing MVP product

This UI is an independent student research prototype inspired by Google Pay / Material Design — **not an official Google product**.
