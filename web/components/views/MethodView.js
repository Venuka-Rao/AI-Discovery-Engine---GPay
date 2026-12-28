'use client'
import {Check} from '../Study.js'
import {Quality} from '../Research.js'
import {ideas} from '../../lib/research.mjs'

import WorkflowDiagram from '../WorkflowDiagram.js'

export default function MethodView({ stats, insights }) {
  const meta = insights?.meta || {}
  const funnel = insights?.metrics?.funnel || {}

  return (
    <div className="stack">
      <p className="page-lead">
        Short version of how this research was done — and what you should <em>not</em> conclude from it.
      </p>
      <Check/> 
      <Quality/>

      <WorkflowDiagram />

      <section className="card">
        <h2 className="title-section">In one minute</h2>
        <ol className="body">
          <li>We collected public feedback about splitting bills and settling up.</li>
          <li>We cleaned junk and kept posts that looked relevant.</li>
          <li>We reviewed a sample by hand, then ran a small live AI pilot.</li>
          <li>We grouped themes and scored opportunity ideas only when evidence was strong enough.</li>
          <li>We separately reviewed 50 new records and compared 20 human labels with a second reading.</li>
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
            Behavioural opportunities compared: {ideas.length}
          </li>
        </ul>
        <p className="meta-line">
          The three discovery samples cover 133 distinct IDs. The validation set overlaps earlier hand reviews and is excluded from these totals as a separate sample.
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
        <h2>How we selected the 50 additional comments</h2>
        <p>From a screened pool of 200 we excluded previously published IDs and validation IDs, prioritised GPay mentions, then repayment and splitting terms. We took 18 Reddit comments, 18 Google Play reviews and 14 YouTube comments. The screened pool had no eligible App Store entries.</p>
        <p>ChatGPT read each comment and assigned one primary theme, evidence type, group context, role, payment state, method and seven-day outcome. Summaries are paraphrases. Unstated details remain unknown. We separated personal reports (23) from advice (12), opinions (8), praise (6) and a request (1).</p>
        <p>We looked for helpful experiences and counterexamples. Self-selection, platform mix, missing timelines and unverified geography limit generalisation. The first sample’s ranking stays separate so selecting repayment keywords cannot inflate its scores.</p>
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
