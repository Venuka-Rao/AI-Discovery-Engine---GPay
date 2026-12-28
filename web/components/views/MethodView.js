'use client'

import WorkflowDiagram from '../WorkflowDiagram.js'

export default function MethodView({ stats, insights }) {
  const meta = insights?.meta || {}
  const funnel = insights?.metrics?.funnel || {}

  return (
    <div className="stack">
      <p className="page-lead">
        Short version of how this research was done — and what you should <em>not</em> conclude from it.
      </p>

      <WorkflowDiagram />

      <section className="card">
        <h2 className="title-section">In one minute</h2>
        <ol className="body">
          <li>We collected public feedback about splitting bills and settling up.</li>
          <li>We cleaned junk and kept posts that looked relevant.</li>
          <li>We reviewed a sample by hand, then ran a small live AI pilot.</li>
          <li>We grouped themes and scored opportunity ideas only when evidence was strong enough.</li>
          <li>We still need independent human checks before claiming AI accuracy.</li>
        </ol>
      </section>

      <section className="card">
        <h2 className="title-section">Where the feedback came from</h2>
        <p className="body">
          {Object.entries(stats?.sources || {})
            .map(([s, n]) => `${s}: ${n.toLocaleString('en-IN')}`)
            .join(' · ')}
        </p>
        <p className="body">
          After cleaning: {(stats?.clean || 0).toLocaleString('en-IN')} usable records. About shared expenses:{' '}
          {(stats?.candidates || 0).toLocaleString('en-IN')}. Hand-picked sample on this site:{' '}
          {(stats?.selected || 0).toLocaleString('en-IN')} (including {(stats?.recovered || 0).toLocaleString('en-IN')}{' '}
          how-to / tutorial cases kept on purpose).
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">What the numbers on this site cover</h2>
        <ul>
          <li>Hand-reviewed examples shown here: {meta.historical_n ?? stats?.selected ?? 0}</li>
          <li>Live AI results that look complete: {meta.live_n ?? 0}</li>
          <li>Live AI results that are incomplete / need a human look: {meta.partial_n ?? 0}</li>
          <li>Fake / test examples published as findings: {meta.synthetic_n ?? 0}</li>
          <li>Approved for the live AI pilot: {funnel.approved_for_inference ?? '—'}</li>
          <li>Theme groups: {meta.themes ?? 0}</li>
          <li>
            Opportunity ideas scored / still unscored: {meta.opportunities_ranked ?? 0} /{' '}
            {meta.opportunities_unranked ?? 0}
          </li>
        </ul>
        <p className="meta-line">
          The hand-reviewed sample is not “all AI work done.” Hundreds of candidates are still unapproved for live AI.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">What “settled in 7 days” means here</h2>
        <p className="body">
          We only count a bill as settled quickly if every share is paid or clearly recorded within 7 days of entry.
          If dates are missing, we mark it unknown — we do not invent a speed. Public comments almost never have both
          timestamps, so this is not Google Pay’s official settlement KPI.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">How we check the AI</h2>
        <p className="body">
          We set aside 20 examples for a blind human check. Until those labels are finished, accuracy scores stay{' '}
          <strong>pending</strong> — we will not invent them. An earlier keyword filter is separate from this AI check.
          Google Pay mentions, competitor apps, and tutorials are tagged separately so we do not mix them up.
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">AI Evidence Log</h2>
        <p className="body">
          One shareable write-up of sources, method, coverage, and limits — safe for mentors (no private raw files).
        </p>
        <p>
          <a href="/ai-evidence-log" target="_blank" rel="noopener noreferrer">
            Open AI Evidence Log ↗
          </a>
        </p>
      </section>

      <section className="card">
        <h2 className="title-section">Not in this public app</h2>
        <ul>
          <li>Raw private research files and databases</li>
          <li>Bulk AI processing (that stays on the researcher’s laptop)</li>
          <li>A consumer product MVP — this is discovery research only</li>
        </ul>
      </section>

      <section className="card">
        <h2 className="title-section">Access</h2>
        <p className="body">
          No login or passcode. Anyone with the link can explore. Live AI uses a server-held free key with rate limits.
          You can analyse one anonymised comment at a time.
        </p>
      </section>
    </div>
  )
}
