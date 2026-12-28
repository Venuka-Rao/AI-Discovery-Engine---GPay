'use client'
import {Products} from '../Research.js'

import { useMemo, useState } from 'react'
import Badge from '../Badge.js'
import HBarChart, { bucketToItems, bucketDenom } from '../charts/HBarChart.js'
import StackedBarChart from '../charts/StackedBarChart.js'

function hasKnown(bucket) {
  return bucketToItems(bucket).length > 0
}

export default function SegmentsView({ insights }) {
  const metrics = insights?.metrics || {}
  const records = (insights?.records || []).map(r=>({...r,sentiment:r.sentiment?.toLowerCase()}))
  const settlement = metrics.settlement || {}
  const quick = settlement.timing_quick_vs_delayed || {}

  const [badge, setBadge] = useState('all')
  const [source, setSource] = useState('')
  const [sentiment, setSentiment] = useState('')
  const [theme, setTheme] = useState('')

  const sources = [...new Set(records.map((r) => r.source).filter(Boolean))].sort()
  const sentiments = [...new Set(records.map((r) => r.sentiment).filter(Boolean))].sort()
  const themes = [...new Set(records.map((r) => r.primary_theme).filter(Boolean))].sort()

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (badge !== 'all' && r.badge !== badge) return false
      if (source && r.source !== source) return false
      if (sentiment && r.sentiment !== sentiment) return false
      if (theme && r.primary_theme !== theme) return false
      return true
    })
  }, [records, badge, source, sentiment, theme])

  const active = []
  if (badge !== 'all') active.push({ key: 'badge', label: `Badge: ${badge}` })
  if (source) active.push({ key: 'source', label: `Source: ${source}` })
  if (sentiment) active.push({ key: 'sentiment', label: `Sentiment: ${sentiment}` })
  if (theme) active.push({ key: 'theme', label: `Theme: ${theme}` })

  const histProduct = metrics.segments?.product_mentioned?.historical
  const liveProduct = metrics.segments?.product_mentioned?.live

  const stackCats = ['historical', 'live']
  const stackSeries = [
    {
      label: 'Google Pay context',
      values: {
        historical: histProduct?.google_pay?.n || histProduct?.['google pay']?.n || 0,
        live: liveProduct?.google_pay?.n || liveProduct?.['google pay']?.n || 0,
      },
    },
    {
      label: 'Competitor / other',
      values: {
        historical: Object.entries(histProduct || {})
          .filter(([k]) => k !== 'unknown' && !/google/i.test(k))
          .reduce((s, [, v]) => s + (v.n || 0), 0),
        live: Object.entries(liveProduct || {})
          .filter(([k]) => k !== 'unknown' && !/google/i.test(k))
          .reduce((s, [, v]) => s + (v.n || 0), 0),
      },
    },
  ]

  return (
    <div className="stack">
      <p className="page-lead">
        Break the feedback down by role, group type, product, and settlement behaviour. If we do not know a field, we
        leave it as unknown — we do not invent it.
      </p>
      <Products/>

      <div className="line">
        <select aria-label="Evidence type" value={badge} onChange={(e) => setBadge(e.target.value)}>
          <option value="all">All evidence types</option>
          <option value="historical">Hand-reviewed</option>
          <option value="live">Live AI</option>
          <option value="partial">Incomplete AI</option>
          <option value="synthetic">Test example</option>
        </select>
        {sources.length ? (
          <select aria-label="Source" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">All sources</option>
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        ) : null}
        {sentiments.length ? (
          <select aria-label="Sentiment" value={sentiment} onChange={(e) => setSentiment(e.target.value)}>
            <option value="">All sentiments</option>
            {sentiments.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        ) : null}
        {themes.length ? (
          <select aria-label="Theme" value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="">All themes</option>
            {themes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        ) : null}
        <button
          type="button"
          onClick={() => {
            setBadge('all')
            setSource('')
            setSentiment('')
            setTheme('')
          }}
        >
          Reset filters
        </button>
        <span className="inline-count">{filtered.length.toLocaleString('en-IN')} in view</span>
      </div>

      {active.length ? (
        <div className="line">
          {active.map((a) => (
            <span className="chip active" key={a.key}>
              {a.label}
            </span>
          ))}
        </div>
      ) : null}

      <div className="grid-2">
        {hasKnown(metrics.segments?.role) ? (
          <HBarChart
            title="Who was speaking (live AI pilot)"
            items={bucketToItems(metrics.segments.role)}
            denominator={bucketDenom(metrics.segments.role)}
          />
        ) : (
          <section className="card">
            <h2 className="title-section">Who was speaking (live AI pilot)</h2>
            <div className="empty-state">Not enough clear roles in this small pilot yet.</div>
          </section>
        )}
        {hasKnown(metrics.segments?.group_type) ? (
          <HBarChart
            title="What kind of group (live AI pilot)"
            items={bucketToItems(metrics.segments.group_type)}
            denominator={bucketDenom(metrics.segments.group_type)}
          />
        ) : (
          <section className="card">
            <h2 className="title-section">What kind of group (live AI pilot)</h2>
            <div className="empty-state">Not enough clear group types in this small pilot yet.</div>
          </section>
        )}
      </div>

      <div className="grid-2">
        <HBarChart
          title="Google Pay vs other apps (hand-reviewed)"
          items={bucketToItems(histProduct)}
          denominator={bucketDenom(histProduct)}
          note="Mentions we labelled in summaries — not a market-share figure."
        />
        <HBarChart
          title="App mentioned (live AI pilot)"
          items={bucketToItems(liveProduct)}
          denominator={bucketDenom(liveProduct)}
        />
      </div>

      <StackedBarChart
        title="App mentions · hand-reviewed vs live AI"
        categories={stackCats}
        series={stackSeries}
        note="Only labelled mentions. Many comments never name an app."
      />

      <section className="card">
        <h2 className="title-section">Paid back quickly vs slowly</h2>
        <p className="body">
          {quick.note || 'Only comments where we could tell if money moved within about a week.'}
        </p>
        <p className="body">
          Quick: <strong>{quick.quick?.n ?? 0}</strong> of {quick.quick?.denominator ?? 0} · Slow:{' '}
          <strong>{quick.delayed?.n ?? 0}</strong> · Unknown left out:{' '}
          {settlement.within_seven_days?.unknown_excluded ?? '—'}
        </p>
        <p className="meta-line">
          The live pilot rarely says whether payment finished. Clearer “paid on time” stories show up more in the
          hand-reviewed Timing examples.
        </p>
      </section>

      <HBarChart
        title="Payment status (live AI pilot)"
        items={bucketToItems(settlement.payment_state)}
        denominator={bucketDenom(settlement.payment_state)}
      />

      <section className="card">
        <h2 className="title-section">Examples matching your filters</h2>
        {filtered.slice(0, 12).map((r) => (
          <article key={r.record_id + r.badge} style={{ marginBottom: 12 }}>
            <div className="line" style={{ margin: 0 }}>
              <strong>{r.record_id}</strong>
              <Badge kind={r.badge} />
              <span className="meta-line">{[r.source, r.sentiment, r.primary_theme].filter(Boolean).join(' · ')}</span>
            </div>
            <p className="body">{r.summary || r.quote || 'No published summary.'}</p>
          </article>
        ))}
      </section>
    </div>
  )
}
