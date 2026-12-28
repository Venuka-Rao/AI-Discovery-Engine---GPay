# Google Pay India • AI discovery starter

Open this extracted folder in Cursor. It is a new Next.js project. The web folder contains everything needed for Vercel. The private folder is for local research only. Start with Node.js 24 LTS and npm. You do not need Python or SQLite installed to launch the app.

## First prompt for Cursor Agent

> Read START_HERE.md, PROJECT_BRIEF.md and web/README.md. Keep private/ out of Git, Vercel, model context and logs. Work inside web/. Check Node and npm, run npm ci, npm test and npm run build. Fix any setup issues. Start npm run dev and give me the local URL. Do not deploy, send feedback externally or use paid APIs.

## Manual start in PowerShell

Open a terminal at the extracted project root.

    cd web
    npm ci
    npm test
    npm run dev

Visit http://localhost:3000. Stop the server with Ctrl+C. On Windows, use npm.cmd instead of npm if PowerShell blocks npm.ps1.

## Five-minute walkthrough

1. Coded evidence opens with 74 selected examples and 22 source-linked excerpts. Try Context → GPay mention, which yields 9. Two further records are tutorial questions. Clear filters.
2. Private CSV → choose private/raw_feedback.csv. Expect 8,769 rows. Switch to cleaned_feedback.csv for 5,160 or relevant_feedback.csv for 923 keyword candidates. This is a browser-only viewer, not a bulk AI upload. Only use private data on your trusted local copy.
3. Method explains the denominators. Of the 923 candidates, 72 were selected. Two multilingual tutorial questions were recovered separately. The other 851 matches have not been individually adjudicated.
4. Live AI test → load the synthetic example. A real request needs server configuration (web/README.md). The tester processes one anonymous comment at a time and allows exporting the result. It does not update the historic sample.
5. For evaluation, label private/golden_set.csv before comparing with predictions. Blind_check.html measures the earlier keyword screen only. Record disagreements and changes. Do not present this as independent LLM accuracy.

## Storage

SQLite is an embedded database engine. private/research.sqlite is a ready-to-open local snapshot. A viewer such as DB Browser for SQLite can open it directly. In Execute SQL try

    SELECT source, COUNT(*) FROM raw_feedback GROUP BY source;
    SELECT theme, sentiment, COUNT(*) FROM coded GROUP BY theme, sentiment;

The database contains raw_feedback, cleaned_feedback, relevant_feedback, processing_log and coded. CSVs and SQLite do not sync automatically. ai_analysis.json contains the same 74 interpretations as the public snapshot. Local edits do not change the website. Nothing automatically uploads. The private folder is ignored by Git and Cursor indexing. Do not drag it into a public repository.

## Next Cursor prompt for full-scale discovery

> Read the project brief. Extend this starter with a separate local-only batch runner. Do not upload the private archive. Accept researcher-approved sanitised records using record_id, source, platform and feedback_text. Add a dry run and require explicit opt-in before any provider calls. Preserve original IDs locally. Implement exact and near duplicate review, multilingual relevance and an unknown state. Add group type, role, reason for delay, quick closure, communication, settlement channel, outside recording, unmet need and explicit timing evidence. Separate model outputs from prior labels and exclude labels, URLs and handles from requests. Cache validated outputs by text hash, prompt version and model. Resume after rate limits, stop at the free quota, and never silently switch models. Store results in a separate local SQLite file. Test on synthetic records only. Add an independent golden-set comparison, prompt version log and quote integrity tests. Compare opportunities with size, contrary evidence and uncertainty. No paid operations, deployment, messages or payment actions.

This starter implements a research explorer and single-record test. Bulk inference, incremental research runs, online persistence, automated clustering and LLM accuracy scoring remain future work. The separate consumer MVP is outside this package.
