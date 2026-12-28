'use client'

import Badge from '../Badge.js'
import DoughnutChart from '../charts/DoughnutChart.js'
import FunnelChart from '../charts/FunnelChart.js'
import HBarChart, { bucketToItems } from '../charts/HBarChart.js'

export default function OverviewView({ stats, insights }) {
  const meta = insights?.meta || {}
  const metrics = insights?.metrics || {}
  const funnel = metrics.funnel || {}
  const themes = insights?.themes || []
  const pain = (metrics.pain_points || []).slice(0, 5)
  const ranked = (insights?.opportunities || []).filter((o) => o.ranked)

  const sourceItems = Object.entries(stats?.sources || {}).map(([label, value]) => ({ label, value }))
  const sentimentCombined = metrics.sentiment?.combined?.counts || {}
  const sentimentItems = Object.entries(sentimentCombined)
    .filter(([k]) => k !== 'unknown')
    .map(([label, value]) => ({ label, value: Number(value) || 0 }))

  const funnelSteps = [
    { label: 'Collected (published stats)', value: Number(stats?.total) || 0 },
    { label: 'Cleaned', value: Number(stats?.clean) || 0 },
    { label: 'Relevant candidates', value: Number(stats?.candidates) || 0 },
    { label: 'Historical coded sample', value: Number(meta.historical_n) || Number(stats?.selected) || 0 },
    {
      label: 'Live AI analysed (approved pilot)',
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
    <div>
      <p className="body" style={{ marginTop: 8, maxWidth: 52 * 16 }}>
        What happens between adding a bill and settling the final share? KPIs below use published research
        artefacts only — not fabricated rates.
      </p>

      <div className="kpi-grid" style={{ marginTop: 16 }}>
        <div className="kpi-card">
          <div className="label">Collected records</div>
          <div className="kpi-value">{(stats?.total || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="kpi-card">
          <div className="label">Cleaned</div>
          <div className="kpi-value">{(stats?.clean || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="kpi-card">
          <div className="label">Relevant candidates</div>
          <div className="kpi-value">{(stats?.candidates || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="kpi-card">
          <div className="label">AI-analysed (live pilot)</div>
          <div className="kpi-value">
            {((meta.live_n || 0) + (meta.partial_n || 0)).toLocaleString('en-IN')}
          </div>
          <p className="caption">
            <Badge kind="live" /> {meta.live_n || 0} · <Badge kind="partial" /> {meta.partial_n || 0}
          </p>
        </div>
        <div className="kpi-card">
          <div className="label">Theme clusters</div>
          <div className="kpi-value">{(meta.themes || themes.length || 0).toLocaleString('en-IN')}</div>
        </div>
        <div className="kpi-card">
          <div className="label">Opportunity areas</div>
          <div className="kpi-value">
            {((meta.opportunities_ranked || 0) + (meta.opportunities_unranked || 0)).toLocaleString('en-IN')}
          </div>
          <p className="caption">
            Ranked {meta.opportunities_ranked || 0} · Unranked {meta.opportunities_unranked || 0}
          </p>
        </div>
      </div>

      {(meta.warnings || []).map((w) => (
        <p className="warn" key={w}>
          {w}
        </p>
      ))}

      <div className="grid-2">
        <FunnelChart
          title="Research processing funnel"
          note={funnel.note || 'Local SQLite funnel counts for approved live analysis; stats KPIs from published snapshot.'}
          steps={funnelSteps}
        />
        <DoughnutChart title="Source distribution (collected)" items={sourceItems} note="From published stats.json corpus mix." />
      </div>

      <div className="grid-2">
        <DoughnutChart
          title="Sentiment (known only)"
          items={sentimentItems}
          note={`Unknown excluded. Known denom ${metrics.sentiment?.combined?.known_denominator ?? '—'}.`}
        />
        <HBarChart title="Top themes by support count" items={themeItems} />
      </div>

      <section className="card">
        <h2 className="title-section">Top pain points (live / partial sample)</h2>
        {pain.length === 0 ? (
          <div className="empty-state">No pain-point rows in the published pilot slice.</div>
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
        <h2 className="title-section">Priority opportunity (ranked only)</h2>
        {ranked.length === 0 ? (
          <div className="empty-state">No fully scored opportunities yet.</div>
        ) : (
          ranked.map((o) => (
            <div key={o.opportunity_id} className="opp-ranked" style={{ paddingLeft: 12, marginBottom: 12 }}>
              <strong>
                {o.opportunity_id} · {o.title}
              </strong>
              <p className="meta-line">Priority index {o.priority_index} · observation vs hypothesis kept separate in Opportunity discovery.</p>
              <p className="body">{o.observation}</p>
            </div>
          ))
        )}
      </section>

      <p className="caption">
        Historical coded sample: {meta.historical_n || 0}. Synthetic published: {meta.synthetic_n || 0}. Live pilot is
        exploratory — not the full candidate pool.
      </p>
    </div>
  )
}
