export const metadata = {
  title: 'AI Evidence Log · Shared expense discovery',
  description:
    'Sanitised AI Evidence Log for shared-expense discovery research. Not an official Google product.',
  robots: { index: false, follow: false },
}

export default function AiEvidenceLogPage() {
  return (
    <main style={{ maxWidth: '44rem', margin: '0 auto', padding: '2rem 1.25rem 3rem' }}>
      <p className="caption">Shared expense discovery · Research prototype · not an official Google product</p>
      <h1 className="title-page">AI Evidence Log</h1>
      <p className="body">
        Sanitised coursework document for mentors. No private archive text, credentials, or human label files.
      </p>
      <p>
        <a href="/">← Back to Discovery Engine</a>
      </p>

      <section className="card">
        <h2 className="title-section">1. Purpose</h2>
        <p className="body">
          This log summarises how public sources were screened, how AI coding was applied, what was validated, and what
          remains unknown. Figures are from published artefacts only.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">2. Sources and funnel</h2>
        <ul>
          <li>Collected records (published stats): <strong>8,769</strong></li>
          <li>Cleaned: <strong>5,160</strong></li>
          <li>Relevant candidates (keyword screen): <strong>923</strong></li>
          <li>Historical coded sample published: <strong>74</strong></li>
          <li>Approved for live inference (pilot): <strong>10</strong></li>
          <li>
            Live AI reportable: <strong>6</strong> · Partial: <strong>4</strong> · Synthetic published:{' '}
            <strong>0</strong>
          </li>
          <li>
            Unapproved candidates remaining: <strong>913</strong> (not processed)
          </li>
        </ul>
        <p className="meta-line">
          Sources include Google Play, App Store, Reddit and YouTube. Counts describe the research pipeline, not a
          Google Pay settlement rate.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">3. Model and contract</h2>
        <ul>
          <li>Contract: V2 nested JSON (prompt / schema version 2.0)</li>
          <li>Live model used in pilot / golden runs: openai/gpt-oss-120b via Groq (free tier)</li>
          <li>Public Live AI route: single anonymised record; server-side key; rate and free-quota limits</li>
          <li>Bulk research: local researcher machine only</li>
        </ul>
        <p className="meta-line">
          Exact excerpts are validated as substrings of source text. Invented quotes are quarantined.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">4. Sample selection</h2>
        <ul>
          <li>Historical 74: curated coded snapshot for the public explorer</li>
          <li>Live pilot 10: explicitly approved candidates (private_analysis)</li>
          <li>Golden set 20: evaluation IDs (golden_evaluation), separate from research insights</li>
        </ul>
        <p className="warn">
          Do not treat the historical 74 or the live pilot as the full AI-processed corpus.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">5. Synthesis (Phase 5)</h2>
        <ul>
          <li>Theme clusters: <strong>12</strong></li>
          <li>
            Opportunities ranked / unranked: <strong>1</strong> / <strong>11</strong>
          </li>
          <li>
            Ranked opportunity: Timing (O009), priority index <strong>63.75</strong>
          </li>
        </ul>
        <p className="meta-line">
          Ranking requires all six PRD score dimensions. Ranks are investigation priorities, not predicted business
          uplift.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">6. Golden-set evaluation</h2>
        <ul>
          <li>
            Human-labelled N: <strong>0</strong> (blind labels not locked)
          </li>
          <li>
            AI predictions available: <strong>19</strong> / 20 (hidden until labels lock)
          </li>
          <li>
            Missing AI ID: A0 (schema / quote validation failed after retries)
          </li>
          <li>
            Agreement, accuracy, precision, recall, F1, confusion matrix: <strong>pending</strong>
          </li>
          <li>
            Quote verification rate: <strong>pending</strong>
          </li>
        </ul>
        <p className="warn">No fabricated evaluation metrics. Values appear only after independent human labelling.</p>
      </section>

      <section className="card">
        <h2 className="title-section">7. Corrections and disagreements</h2>
        <p className="body">
          Engineering corrections include invented-quote quarantine, empty-string coercion to unknown, and free-tier
          spacing for TPM limits.
        </p>
        <p className="meta-line">
          Case-level researcher corrections against golden AI outputs: none yet — awaiting locked human labels.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">8. Exclusions and unknowns</h2>
        <ul>
          <li>Unknown settlement timing excluded from known-time percentages</li>
          <li>Competitor feedback distinguished from Google Pay markers where labelled</li>
          <li>Private SQLite, raw CSVs and human label files are not published</li>
          <li>Paid API usage: none (free credits only)</li>
        </ul>
      </section>

      <section className="card">
        <h2 className="title-section">9. Limitations</h2>
        <ul>
          <li>Live pilot is exploratory and not representative of all 923 candidates</li>
          <li>Public comments rarely contain entry and settlement timestamps</li>
          <li>Golden-set metrics are incomplete until blind labels are finished</li>
          <li>Cross-instance public quotas need Upstash (or equivalent) before heavy production live AI</li>
        </ul>
      </section>

      <p className="caption">
        Coursework handoff · Discovery Engine: <a href="/">application home</a>
      </p>
    </main>
  )
}
