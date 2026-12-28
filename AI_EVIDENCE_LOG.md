# AI Evidence Log

Sanitised coursework document (no private archive text, credentials, or human label files).

**Public view link (when the app is running or deployed):** [`/ai-evidence-log`](http://localhost:3000/ai-evidence-log)

Also mirrored as static HTML: [`web/public/ai-evidence-log.html`](web/public/ai-evidence-log.html)

---

## Purpose

Summarises source funnel, AI method, published synthesis, evaluation status, exclusions and limitations. Figures are from published artefacts only.

## Sources and funnel

| Slice | Count |
|---|---:|
| Collected (stats) | 8,769 |
| Cleaned | 5,160 |
| Relevant candidates | 923 |
| Historical coded (published) | 74 |
| Approved live pilot | 10 |
| Live reportable / partial | 6 / 4 |
| Synthetic published | 0 |
| Unapproved remaining | 913 |

## Model and contract

- V2 nested JSON (prompt/schema `2.0`)
- Live model: `openai/gpt-oss-120b` (Groq free tier)
- Public route: one anonymised record; server-side key; free-tier quotas
- Bulk research: local only

## Synthesis

- Themes: 12
- Opportunities ranked / unranked: 1 / 11
- Ranked: Timing `O009` (index 63.75)
- Ranks are investigation priorities, not predicted uplift

## Golden-set evaluation

- Human labels locked: **0 / 20** → metrics **pending**
- AI predictions frozen: **19 / 20** (`A0` failed validation)
- No fabricated agreement / F1 / confusion figures

## Exclusions

- Unknown timing excluded from known-time rates
- Private SQLite / raw CSVs / human labels not published
- No paid API usage

## Limitations

- Pilot not representative of full candidate pool
- Public comments rarely include both timestamps
- Evaluation incomplete until blind labels lock
- Upstash recommended before multi-instance public live AI
