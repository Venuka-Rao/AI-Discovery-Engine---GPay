# Product requirements • Google Pay India discovery engine

**Version 1.0 · 28 December 2026 · Proposed release scope**  
Owner and primary operator — Growth PM Fellow  
Submission deadline — 7 January 2027, 3:59 PM IST

Read alongside [the assignment](PROJECT_BRIEF.md), [technical design](architechture.md) and [delivery plan](Implementation.md). The assignment governs submission requirements. The product choices below are recommendations for this project.

## 1. Decision the product must support

Which group, moment and unmet need should the PM investigate first to improve full settlement within seven days? The PM must be able to defend that choice with a concrete incident, a competing explanation and a way to disprove it.

An organiser may report an open bill because somebody forgot, the group plans to settle at month end, or a cash payment has not been recorded. The same visible balance can represent each case. The engine must preserve that distinction and say when the evidence is inconclusive.

**Release outcome.** A mentor or any visitor opens a Vercel link without logging in, tries new anonymous feedback, sees a structured conclusion with an exact supporting passage, and can challenge an inference. The PM can separately process approved research in bulk on a local researcher machine, compare groups and evaluate errors. The coursework **AI Evidence Log** is prepared separately (not part of this app’s UI or exports); underlying runs and labels remain available locally.

### Access decision (public, unauthenticated)

The Discovery Engine is **publicly accessible**. There is no login, signup, password, demo passcode, account creation or authentication wall. Visitors must not provide API keys. Anyone with the deployed URL may explore historical dashboards and run single-record Live AI analysis subject to free-tier quotas.

Protections that remain: server-side Groq key; no credentials in the browser; rate limits; configurable per-visitor and global daily request/token ceilings; free-tier-only operation; max input length; privacy filtering; prompt-injection protection; structured output validation; rejection of bulk payloads on the public route; no access to private research archives; no persistent storage of public visitor feedback. When free quota is exhausted, show a friendly message that live AI is temporarily unavailable while keeping coded evidence, filters, insights and method notes open. Bulk research processing stays a private local capability.

### Boundaries

- The discovery engine supports research. The consumer-facing AI MVP is a separate deliverable developed after primary validation.
- No automated debtor reminders, monetary incentives, rewards, gamification or changes to payments or UPI. No money movement, credentials, contacting group members or individual creditworthiness assessments.
- Use permitted public material and consented, de-identified research only. No logged-in scraping. Do not collect names of group members, phone numbers, payment screenshots, UPI IDs or bank details.
- No paid inference, automatic provider switching or infrastructure upgrades. Work pauses when available free capacity is uncertain or exhausted.
- The release covers CSV ingestion, computer-assisted coding, segmentation and evidence-backed comparisons. Additional connectors and XLSX import can follow later. Persistent online visitor accounts are out of scope for this public demo.

## 2. Business metric and evidence limits

**Seven-day settlement rate** = eligible expenses with every required share closed by the deadline ÷ eligible expenses added in the cohort with a full observation window. Count each expense once. Define the window as creation time through exactly 168 hours later, inclusive. Use a single timezone for timestamps.

A share closes when paid in-app or recorded as paid externally. For the operational measure, an external payment made on day two and recorded on day nine misses the deadline. Keep the actual payment date separately where known. A promise, waiver, cancelled group or partial transfer does not establish payment. Flag edits, reversals, cancelled bills and zero-obligation entries for a documented eligibility policy before comparing cohorts.

| Diagnostic | Definition | Observable proxy | Main limitation |
|---|---|---|---|
| Started settling | Expenses with at least one required share closed by day seven / eligible expenses | Did anyone reimburse the payer by then? | The original purchase itself does not count |
| Finished after starting | Fully closed / started by day seven | Did every participant finish? | One participant may lack visibility |
| Last share outstanding | Expenses with exactly one open share at day seven / eligible expenses | Ask the organiser who remained unpaid without requesting identities | Compare similar group sizes |
| Recording delay | External payment time to recorded confirmation | Reconstruct both dates separately | Cash payments can go unrecorded |
| Expected timing | Groups agreeing on a date before settlement / groups reporting an agreement status | Ask when they intended to settle | An agreement can extend beyond day seven |

The first two ratios multiply to the full rate when the started denominator is positive. For an empty denominator show unavailable. Product levers include balance clarity and recording effort. Cash availability, prior agreements and willingness to repay may sit outside product control.

Public feedback lacks a representative expense denominator. Never present the share of complaints or a sentiment score as Google Pay's settlement rate. Report unknown timing separately. Even a self-reported rate must identify its eligible respondents and limitations.

## 3. Starting evidence and product state

| Stage | Count | Meaning |
|---|---:|---|
| Collected | 8,769 | 6,000 Google Play reviews, 500 Apple reviews, 874 Reddit comments, 23 Reddit posts, 1,372 YouTube comments |
| Removed by initial rules | 3,609 | 2,585 normalised repeats and 1,024 low-information or promotional matches |
| Cleaned | 5,160 | Includes 4,237 outside the keyword screen |
| Candidate pool | 923 | 72 selected, 851 without individual adjudication |
| Prior qualitative sample | 74 | 72 selected plus two recovered language misses, with 22 excerpts |
| Human evaluation | 20 | Blank label template. No independent score yet |

The starter provides a Next.js explorer, local CSV preview, single-record Groq route, method page and local SQLite snapshot. Bulk inference, opportunity ranking, persistent review decisions and automated evaluation remain proposed. The earlier sample is a reference, never a training label or assumed answer. Only nine records mention Google Pay and two are tutorial questions. No Google Pay-specific root cause has been established.

## 4. Users and journeys

| User | Job | Done when |
|---|---|---|
| Researcher on a laptop | Find plausible causes across thousands of comments | Can reproduce the funnel and open the source behind each claim |
| Fellow acting as independent reviewer | Check how often the engine is right | Can label without seeing AI answers, then inspect disagreements |
| Mentor or public visitor using the shared URL | Test whether the workflow generalises | Can open the app with no login, submit one anonymous text, observe uncertainty and export a result without private data or API-key access |

**Research journey.** Import → inspect exclusions → approve sanitised inputs → run a resumable analysis → compare groups → inspect conflicting examples → select a research question → validate with people.

**Public / mentor journey.** Open the evidence view (no auth) → narrow to Google Pay → inspect a source → switch to Live AI test → submit one unfamiliar anonymous case → compare the extracted passage to the input. A fixture must always be labelled synthetic. If live quota is exhausted, historical views remain usable.

## 5. Prioritised requirements

P0 is necessary for the testable discovery release. P1 improves researcher efficiency. P2 applies only after the fellowship demo. The implementation phases refer to these IDs.

| ID | Priority | User-facing requirement | Acceptance condition |
|---|---|---|---|
| R01 | P0 | Import multiple CSV sources locally with field mapping and preview | Every row receives an ID or a reason for rejection. A repeated file cannot double the denominator |
| R02 | P0 | Inspect quality, privacy flags and exclusions | Blank, promotional, duplicate and uncertain rows are distinguishable. Restore is logged. No unapproved text leaves the computer |
| R03 | P0 | Run AI on an approved selection and resume after interruptions | Display pending, completed, failed, held and reused counts. Restart does not rerun completed work |
| R04 | P0 | Extract structured findings with support | Record the action, evidence type, timing and uncertainty. Reject invented excerpts and contradictory conclusions |
| R05 | P0 | Compare pain points with uneventful or quick settlement | Each theme displays records, distinct sources or threads, denominators, contrary evidence and unknowns |
| R06 | P0 | Segment and inspect evidence | Filter by source, product, role, group and timing. Filters update counts, excerpts and exports together |
| R07 | P0 | Compare opportunity areas | Every opportunity includes segment, behaviour, outcome, controllability, supporting IDs, limitations and a falsifying question |
| R08 | P0 | Evaluate AI against independent labels | Blind labelling precedes comparison. Missing labels never count as agreement. Export disagreements and reviewer rationale |
| R09 | P0 | Produce evidence log | Separate assignment deliverable (not in Discovery Engine UI). Local evaluation artefacts + preserved runs support it later |
| R10 | P0 | Provide a live Vercel workflow | Anyone with the URL can submit one anonymous text without login, passcode, provider key, corpus access or another visitor's data |
| R11 | P1 | Improve discovery across languages and similar posts | Inspect similar pairs, review borderline exclusions and expand a theme without overwriting previous results |
| R12 | P1 | Compare primary research against hypotheses | Preserve consent status and distinguish supporting, contradictory and inconclusive interviews |
| R13 | P2 | Save research histories across devices | Introduce hosted storage only when shared durable access is required |

## 6. Interpretation and interaction rules

Capture the initiating motivation, expected next action, who fronted the expense, who settled last if stated, channel, elapsed time, trust concerns, conversations outside the app and workarounds. Preserve the original language internally. A translation is a separate interpretation. Unknown is an acceptable value.

| Illustrative synthetic text | Expected result |
|---|---|
| “The dinner was last month. I just added it.” | Expense age cannot be substituted for entry age |
| “All four shares were recorded 168 hours after entry.” | Full closure within the window |
| “Three of four paid by day two.” | Partial at that observation. Day-seven result unknown |
| “I paid cash yesterday but it still shows open.” | Separate money movement from recording. Group completion unknown |
| “We always clear everything on payday.” | Planned batching. No inferred distress or actual duration |
| “The bank balance button is slow.” | Irrelevant unless the text links it to a shared expense |

A single author can mention multiple obstacles. Count them once per theme and label overlapping totals. Keep one primary theme for exclusive charts. Distinguish first-hand accounts from advice, feature requests, jokes and documentation. A tutorial question cannot prove a defect. Source popularity does not establish behaviour frequency.

## 7. Opportunity comparison and primary validation

For each opportunity, answer “Who is trying to do what, when does it break down, and what observable outcome could improve?” Compare with at least one alternative explanation. Preserve a reason for deferring any high-frequency but weakly supported idea.

Proposed comparison criteria are evidence frequency 20%, severity 20%, relevance to seven-day closure 25%, product influence 15%, evidence confidence 10% and cross-source consistency 10%. Show components and rationale, allow weights to change and leave incomplete cases unranked. These are prioritisation judgements. No predicted business uplift is implied.

Recruit respondents with a shared expense in the past three months. Use a survey and/or five to six interviews covering quick and slow outcomes across multiple group types. Ask about the last actual bill, the expected date, what each person did, payment and recording separately, and what would have changed the outcome. Seek at least one example that contradicts the leading hypothesis. Document how the chosen segment and root cause changed.

## 8. Release quality and assessment

| Check | Proposed release rule |
|---|---|
| Provenance | Every published claim links to approved IDs. Every displayed verbatim excerpt matches the approved text |
| Accounting | Imported counts reconcile to mutually exclusive dispositions. Display partial coverage when work remains |
| Evaluation | Report human-labelled count, agreements, errors, abstentions and class support. No invented accuracy target or result |
| Privacy | Zero raw archive files, reviewer labels, model credentials or private logs in deployment |
| Reliability | Live test handles quota, unavailable provider and bad input without substituting a historical result |
| Accessibility | Controls support keyboard use. Text, counts and labels convey chart meaning without colour |
| Decision quality | The recommended research priority has a counterexample or an explicit evidence gap and a validation plan |

**Submission handoff.** Supply a testable discovery link, one discovery slide in the anonymous ten-slide deck and one viewable AI evidence log. Explain source coverage → AI method → validation → decision. The consumer MVP needs its own deployed link and testing with at least three target users. Check the full formatting and access requirements in PROJECT_BRIEF.md.
