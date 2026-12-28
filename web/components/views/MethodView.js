'use client'

export default function MethodView({ stats, insights }) {
  const meta = insights?.meta || {}
  const funnel = insights?.metrics?.funnel || {}

  return (
    <div>
      <p className="body" style={{ marginTop: 8 }}>
        How this research sample was built, what it can and cannot claim, and what stays outside this public app.
      </p>

      <section className="card">
        <h2 className="title-section">Corpus funnel</h2>
        <p className="body">
          {Object.entries(stats?.sources || {})
            .map(([s, n]) => `${s} ${n.toLocaleString('en-IN')}`)
            .join(' · ')}
        </p>
        <p className="body">
          {(stats?.clean || 0).toLocaleString('en-IN')} records passed duplicate and low-signal filters. Of{' '}
          {(stats?.candidates || 0).toLocaleString('en-IN')} keyword matches,{' '}
          {((stats?.selected || 0) - (stats?.recovered || 0)).toLocaleString('en-IN')} were selected. Another{' '}
          {(stats?.recovered || 0).toLocaleString('en-IN')} tutorial questions were recovered outside that screen.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">Published analysis coverage</h2>
        <ul>
          <li>Historical coded observations: {meta.historical_n ?? stats?.selected ?? 0}</li>
          <li>Live AI (reportable): {meta.live_n ?? 0}</li>
          <li>Partial live: {meta.partial_n ?? 0}</li>
          <li>Synthetic published: {meta.synthetic_n ?? 0}</li>
          <li>Approved for inference (local funnel): {funnel.approved_for_inference ?? '—'}</li>
          <li>Theme clusters: {meta.themes ?? 0}</li>
          <li>
            Opportunities ranked / unranked: {meta.opportunities_ranked ?? 0} / {meta.opportunities_unranked ?? 0}
          </li>
        </ul>
        <p className="meta-line">
          The historical coded sample is not the full AI-processed corpus. Remaining unapproved candidates are not
          processed in this public app.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">Metric definition</h2>
        <p className="body">
          Count a bill only when all shares are paid or recorded externally within 168 hours of entry. Treat missing
          dates as unknown. Public comments rarely contain both timestamps. Do not treat complaint share as a Google
          Pay settlement rate.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">Validation status</h2>
        <p className="body">
          Independent golden-set accuracy is scored locally by the researcher and stays pending until blind labels are
          locked. Keyword screening (Blind_check) is separate from LLM evaluation. Google Pay mentions, tutorial
          questions and competitor reports keep separate labels.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">AI Evidence Log</h2>
        <p className="body">
          Sanitised coursework document with source funnel, method, coverage, evaluation status and limitations. No
          private archive text or human label files.
        </p>
        <p>
          <a href="/ai-evidence-log" target="_blank" rel="noopener noreferrer">
            Open AI Evidence Log ↗
          </a>
        </p>
        <p className="meta-line">
          Evaluation metrics remain pending until golden-set blind labels are locked. After deploy, use the same path on
          your Vercel URL for the deck link.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">Out of scope for this application</h2>
        <ul>
          <li>Private research archives, SQLite databases and human label files</li>
          <li>Bulk inference and researcher labelling UI (localhost tools only)</li>
          <li>Consumer-facing MVP product</li>
        </ul>
      </section>

      <section className="card">
        <h2 className="title-section">Access and safety</h2>
        <p className="body">
          Password-free public access. Server-side Groq key, rate and free-tier quotas, input validation, privacy
          filters and structured-output checks. Visitors analyse one sanitised record at a time.
        </p>
      </section>
    </div>
  )
}
