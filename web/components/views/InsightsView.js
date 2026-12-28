'use client'
import {Findings} from '../Study.js'
import {Cards} from '../Research.js'
import {pain as distinctPain} from '../../lib/research.mjs'

import { useState } from 'react'
import Badge from '../Badge.js'
import HBarChart, { bucketToItems } from '../charts/HBarChart.js'
import QuoteDrawer from '../QuoteDrawer.js'

export default function InsightsView({ insights }) {
  const [drawerId, setDrawerId] = useState(null)
  const metrics = insights?.metrics || {}
  const themes = insights?.themes || []
  const byId = Object.fromEntries((insights?.records || []).map((r) => [r.record_id, r]))
  const pain = distinctPain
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
    <div className="stack">
      <p className="page-lead">
        What people keep talking about: themes, motivations, barriers, and pain points. On opportunity cards we
        separate <strong>what we saw</strong> from <strong>what we think it might mean</strong>.
      </p>
      <Findings/> 
      <h2>Original 72-record comparison</h2><Cards/>

      <div className="grid-2">
        <HBarChart
          title="How people felt"
          items={sentimentItems}
          denominator={metrics.sentiment?.combined?.known_denominator}
          note="Only records with a clear sentiment. Unknowns are left out of the %."
        />
        <section className="card">
          <h2 className="title-section">Themes we found</h2>
          <ul className="theme-list">
            {themes.map((t) => (
              <li key={t.theme_id}>
                <strong>
                  {t.theme_id} · {t.canonical_label}
                </strong>
                <span className="meta-line">
                  n={(t.supporting_ids || []).length} · hand-reviewed {(t.historical_ids || []).length} · Groq 
                  {(t.live_ids || []).length}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <h2 className="title-section">Why people use these tools</h2>
          {motivations.length === 0 ? (
            <div className="empty-state">Not enough clear motivations in the small live pilot yet.</div>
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
          <h2 className="title-section">What gets in the way</h2>
          <h3 className="title-section" style={{ fontSize: '0.95rem' }}>
            Product / UX issues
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
            People / social issues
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
        <h2 className="title-section">Specific pain points (with quotes)</h2>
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
