'use client'

import Badge from '../Badge.js'
import DoughnutChart from '../charts/DoughnutChart.js'
import FunnelChart from '../charts/FunnelChart.js'
import HBarChart from '../charts/HBarChart.js'

const PLAIN_WARNINGS = [
  'Missing dates are treated as “unknown” — we never guess settlement speed.',
  'Complaints are not the same as Google Pay’s real settlement success rate.',
  'The live AI sample is a small pilot, not the full set of candidates.',
]

export default function OverviewView({ stats, insights }) {
  const meta = insights?.meta || {}
  const metrics = insights?.metrics || {}
  const themes = insights?.themes || []
  const pain = (metrics.pain_points || []).slice(0, 5)
  const ranked = (insights?.opportunities || []).filter((o) => o.ranked)

  const sourceItems = Object.entries(stats?.sources || {}).map(([label, value]) => ({ label, value }))
  const sentimentCombined = metrics.sentiment?.combined?.counts || {}
  const sentimentItems = Object.entries(sentimentCombined)
    .filter(([k]) => k !== 'unknown')
    .map(([label, value]) => ({ label, value: Number(value) || 0 }))

  const funnelSteps = [
    { label: 'All feedback gathered', value: Number(stats?.total) || 0 },
    { label: 'After cleaning noise', value: Number(stats?.clean) || 0 },
    { label: 'About shared expenses', value: Number(stats?.candidates) || 0 },
    { label: 'Human-reviewed sample', value: Number(meta.historical_n) || Number(stats?.selected) || 0 },
    {
      label: 'Checked with live AI (pilot)',
      value: (Number(meta.live_n) || 0) + (Number(meta.partial_n) || 0),
    },
  ]

  const themeItems = themes
    .map((t) => ({
      label: t.canonical_label || t.theme_id,
      value: (t.supporting_ids || []).length,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8)

  return (
    <div className="stack">
      <p className="page-lead">
        Simple question: after someone adds a shared bill, how hard is it to get everyone paid up?
        This page shows what we found from real public feedback — not made-up numbers.
      </p>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="label">Feedback we collected</div>
          <div className="kpi-value">{(stats?.total || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="kpi-card">
          <div className="label">Usable after cleaning</div>
          <div className="kpi-value">{(stats?.clean || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="kpi-card">
          <div className="label">About splitting / settling</div>
          <div className="kpi-value">{(stats?.candidates || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="kpi-card">
          <div className="label">Run through live AI (pilot)</div>
          <div className="kpi-value">
            {((meta.live_n || 0) + (meta.partial_n || 0)).toLocaleString('en-IN')}
          </div>
          <div className="kpi-meta">
            <span className="kpi-meta-row">
              <Badge kind="live" /> clear {meta.live_n || 0}
            </span>
            <span className="kpi-meta-row">
              <Badge kind="partial" /> incomplete {meta.partial_n || 0}
            </span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="label">Themes we grouped</div>
          <div className="kpi-value">{(meta.themes || themes.length || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="kpi-card">
          <div className="label">Opportunity ideas</div>
          <div className="kpi-value">
            {((meta.opportunities_ranked || 0) + (meta.opportunities_unranked || 0)).toLocaleString('en-IN')}
          </div>
          <p className="caption">
            {meta.opportunities_ranked || 0} scored for priority · {meta.opportunities_unranked || 0} still need more
            evidence
          </p>
        </div>
      </div>

      <ul className="warn-list">
        {PLAIN_WARNINGS.map((w) => (
          <li className="warn" key={w}>
            {w}
          </li>
        ))}
      </ul>

      <div className="grid-2">
        <FunnelChart
          title="How the research was narrowed"
          note="We start wide, then keep only feedback that is usable and on-topic."
          steps={funnelSteps}
        />
        <DoughnutChart
          title="Where the feedback came from"
          items={sourceItems}
          note="Mix of app reviews, Reddit, and YouTube."
        />
      </div>

      <div className="grid-2">
        <DoughnutChart
          title="How people felt (when we can tell)"
          items={sentimentItems}
          note={`Based on ${metrics.sentiment?.combined?.known_denominator ?? '—'} records with a clear sentiment. “Unknown” is left out of the %.`}
        />
        <HBarChart title="Biggest themes (by how often they show up)" items={themeItems} />
      </div>

      <section className="card">
        <h2 className="title-section">Top pain points from the AI pilot</h2>
        {pain.length === 0 ? (
          <div className="empty-state">No pain points in this small pilot yet.</div>
        ) : (
          <ul className="theme-list">
            {pain.map((p) => (
              <li key={p.record_id + p.label}>
                <span>
                  <Badge kind={p.badge} /> {p.record_id} — {p.label}
                </span>
                {p.evidence_sample ? <blockquote>“{p.evidence_sample}”</blockquote> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2 className="title-section">Top opportunity to investigate next</h2>
        {ranked.length === 0 ? (
          <div className="empty-state">Nothing fully scored yet — see Opportunity ideas for the full list.</div>
        ) : (
          ranked.map((o) => (
            <div key={o.opportunity_id} className="opp-ranked opp-snippet">
              <strong className="opp-snippet-title">
                {o.title} ({o.opportunity_id})
              </strong>
              <p className="meta-line">
                Priority score {o.priority_index} / 100 · this is “what to dig into next”, not a promise of business
                impact
              </p>
              <p className="body">{o.observation}</p>
            </div>
          ))
        )}
      </section>

      <p className="caption">
        Human-reviewed sample on the site: {meta.historical_n || 0} examples. Live AI pilot is a first look only —{' '}
        {913} candidates are still waiting for approval before more AI runs.
      </p>
    </div>
  )
}
