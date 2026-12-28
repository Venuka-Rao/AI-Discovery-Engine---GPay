'use client'

import { useState } from 'react'
import Badge from '../Badge.js'
import HBarChart, { bucketToItems } from '../charts/HBarChart.js'
import QuoteDrawer from '../QuoteDrawer.js'

export default function InsightsView({ insights }) {
  const [drawerId, setDrawerId] = useState(null)
  const metrics = insights?.metrics || {}
  const themes = insights?.themes || []
  const byId = Object.fromEntries((insights?.records || []).map((r) => [r.record_id, r]))
  const pain = metrics.pain_points || []
  const motivations = Object.entries(metrics.motivations || {})
    .filter(([k]) => k !== 'unknown')
    .sort((a, b) => (b[1].n || 0) - (a[1].n || 0))
  const functional = Object.entries(metrics.barriers?.functional || {}).filter(([k]) => k !== 'unknown')
  const behavioural = Object.entries(metrics.barriers?.behavioural || {}).filter(([k]) => k !== 'unknown')

  const sentimentItems = bucketToItems(
    Object.fromEntries(
      Object.entries(metrics.sentiment?.combined?.counts || {}).map(([k, n]) => [
        k,
        { n, denominator: metrics.sentiment?.combined?.known_denominator },
      ]),
    ),
  )

  return (
    <div>
      <p className="body" style={{ marginTop: 8 }}>
        Themes and pain points from historical coding plus the approved live pilot. Labels mark{' '}
        <strong>observations</strong> separately from <strong>hypotheses</strong> on opportunity cards.
      </p>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <HBarChart
          title="Sentiment distribution"
          items={sentimentItems}
          denominator={metrics.sentiment?.combined?.known_denominator}
          note="Unknowns excluded from known percentages."
        />
        <section className="card">
          <h2 className="title-section">Emerging themes</h2>
          <ul className="theme-list">
            {themes.map((t) => (
              <li key={t.theme_id}>
                <strong>
                  {t.theme_id} · {t.canonical_label}
                </strong>
                <span className="meta-line">
                  n={(t.supporting_ids || []).length} · hist={(t.historical_ids || []).length} · live=
                  {(t.live_ids || []).length}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <h2 className="title-section">User motivations</h2>
          {motivations.length === 0 ? (
            <div className="empty-state">No known motivation labels in the live slice.</div>
          ) : (
            <ul>
              {motivations.slice(0, 10).map(([k, v]) => (
                <li key={k}>
                  {k}{' '}
                  <span className="meta-line">
                    n={v.n}/{v.denominator}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2 className="title-section">Barriers</h2>
          <h3 className="title-section" style={{ fontSize: '0.95rem' }}>
            Functional
          </h3>
          <ul>
            {functional.map(([k, v]) => (
              <li key={k}>
                {k}{' '}
                <span className="meta-line">
                  n={v.n}/{v.denominator}
                </span>
              </li>
            ))}
          </ul>
          <h3 className="title-section" style={{ fontSize: '0.95rem' }}>
            Behavioural
          </h3>
          <ul>
            {behavioural.map(([k, v]) => (
              <li key={k}>
                {k}{' '}
                <span className="meta-line">
                  n={v.n}/{v.denominator}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card">
        <h2 className="title-section">Pain point identification</h2>
        <ul className="theme-list">
          {pain.slice(0, 20).map((p) => (
            <li key={p.record_id + p.label}>
              <div>
                <Badge kind={p.badge} />{' '}
                <button type="button" className="linkish" onClick={() => setDrawerId(p.record_id)}>
                  {p.record_id}
                </button>{' '}
                — {p.label}
              </div>
              {p.evidence_sample ? <blockquote>“{p.evidence_sample}”</blockquote> : null}
            </li>
          ))}
        </ul>
      </section>

      <QuoteDrawer open={Boolean(drawerId && byId[drawerId])} record={byId[drawerId]} onClose={() => setDrawerId(null)} />
    </div>
  )
}
