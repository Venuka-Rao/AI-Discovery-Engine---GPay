'use client'

import { useMemo, useState } from 'react'
import Badge from './Badge.js'
import Funnel from './Funnel.js'
import OpportunityTable from './OpportunityTable.js'
import QuoteDrawer from './QuoteDrawer.js'

function CountBars({ title, bucket, note }) {
  if (!bucket) return null
  const entries = Object.entries(bucket)
    .filter(([k]) => k !== 'unknown')
    .map(([k, v]) => [k, typeof v === 'object' ? v.n : v])
    .sort((a, b) => b[1] - a[1])
  const unknown = bucket.unknown?.n || bucket.unknown_count || 0
  const denom = entries[0] ? (typeof bucket[entries[0][0]] === 'object' ? bucket[entries[0][0]].denominator : null) : null
  const max = Math.max(...entries.map(([, n]) => n), 1)
  return (
    <section className="insight-block">
      <h2>{title}</h2>
      {note ? <p>{note}</p> : null}
      {denom != null ? <p className="meta-line">Denominator {denom.toLocaleString('en-IN')}{unknown ? ` · unknown ${unknown}` : ''}</p> : null}
      {entries.length === 0 ? <p className="meta-line">No known values in this slice.</p> : null}
      {entries.map(([k, n]) => (
        <div className="bar" key={k}>
          {k}
          <progress value={n} max={max} />
          <strong>{n}</strong>
        </div>
      ))}
    </section>
  )
}

function ThemeList({ themes, onSelect }) {
  return (
    <section className="insight-block">
      <h2>Emerging themes</h2>
      <p>Clusters from historical coded evidence plus live AI primary themes. IDs are stable within taxonomy phase5_v1.</p>
      <ul className="theme-list">
        {(themes || []).map((t) => (
          <li key={t.theme_id}>
            <button type="button" className="linkish" onClick={() => onSelect(t.supporting_ids || [])}>
              <strong>{t.theme_id}</strong> {t.canonical_label}
            </button>
            <span className="meta-line">
              n={(t.supporting_ids || []).length} · hist={(t.historical_ids || []).length} · live={(t.live_ids || []).length}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function InsightsDashboard({ data }) {
  const [filterBadge, setBadge] = useState('all')
  const [filterSource, setSource] = useState('')
  const [selectedIds, setSelectedIds] = useState(null)
  const [drawerId, setDrawerId] = useState(null)

  const records = data?.records || []
  const byId = useMemo(() => Object.fromEntries(records.map((r) => [r.record_id, r])), [records])
  const metrics = data?.metrics || {}
  const meta = data?.meta || {}

  const filtered = useMemo(() => {
    let list = records
    if (filterBadge !== 'all') list = list.filter((r) => r.badge === filterBadge)
    if (filterSource) list = list.filter((r) => r.source === filterSource)
    if (selectedIds) {
      const set = new Set(selectedIds)
      list = list.filter((r) => set.has(r.record_id))
    }
    return list
  }, [records, filterBadge, filterSource, selectedIds])

  const sources = [...new Set(records.map((r) => r.source).filter(Boolean))].sort()
  const pain = metrics.pain_points || []
  const productLive = metrics.segments?.product_mentioned?.live || {}
  const productHist = metrics.segments?.product_mentioned?.historical || {}
  const settlement = metrics.settlement || {}
  const quick = settlement.timing_quick_vs_delayed || {}

  const drawer = drawerId ? byId[drawerId] : null

  return (
    <div className="insights">
      <section className="insight-block">
        <h2>Research overview</h2>
        <p>
          Combined published references: <strong>{meta.historical_n || 0}</strong> historical ·{' '}
          <strong>{meta.live_n || 0}</strong> live AI · <strong>{meta.partial_n || 0}</strong> partial ·{' '}
          <strong>{meta.synthetic_n || 0}</strong> synthetic. Theme clusters: {meta.themes || 0}. Ranked opportunities:{' '}
          {meta.opportunities_ranked || 0} (unranked {meta.opportunities_unranked || 0}).
        </p>
        <p className="meta-line">
          The historical 74 are a coded sample, not the full AI-processed corpus. Live pilot is exploratory only. Unknowns are preserved and excluded from known-time rates.
        </p>
        {(meta.warnings || []).map((w) => (
          <p className="warn" key={w}>{w}</p>
        ))}
      </section>

      <Funnel funnel={metrics.funnel} />

      <div className="line">
        <select aria-label="Badge filter" value={filterBadge} onChange={(e) => setBadge(e.target.value)}>
          <option value="all">All badges</option>
          <option value="historical">Historical</option>
          <option value="live">Live AI</option>
          <option value="partial">Partial</option>
          <option value="synthetic">Synthetic</option>
        </select>
        <select aria-label="Source filter" value={filterSource} onChange={(e) => setSource(e.target.value)}>
          <option value="">All sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <button type="button" onClick={() => { setBadge('all'); setSource(''); setSelectedIds(null) }}>Reset filters</button>
        <h2 className="inline-count">{filtered.length.toLocaleString('en-IN')} records in view</h2>
      </div>

      <div className="charts">
        <ThemeList themes={data?.themes} onSelect={setSelectedIds} />
        <CountBars
          title="Sentiment distribution"
          bucket={
            filterBadge === 'live' || filterBadge === 'partial'
              ? metrics.sentiment?.live
              : filterBadge === 'historical'
                ? metrics.sentiment?.historical
                : Object.fromEntries(
                    Object.entries(metrics.sentiment?.combined?.counts || {}).map(([k, n]) => [
                      k,
                      { n, denominator: metrics.sentiment?.combined?.known_denominator || metrics.sentiment?.combined?.denominator }
                    ])
                  )
          }
          note="Known-sentiment percentages exclude unknowns."
        />
      </div>

      <div className="charts">
        <CountBars title="User segments · role (live)" bucket={metrics.segments?.role} />
        <CountBars title="User segments · group type (live)" bucket={metrics.segments?.group_type} />
      </div>

      <div className="charts">
        <CountBars
          title="Google Pay vs competitor (historical context)"
          bucket={productHist}
          note="Derived from published historical summaries/context markers — not a population rate."
        />
        <CountBars
          title="Product mentioned (live AI)"
          bucket={productLive}
          note="From live relevance.product_mentioned / text markers."
        />
      </div>

      <section className="insight-block">
        <h2>Quick versus delayed settlement</h2>
        <p>{quick.note || 'Quick vs delayed uses within_seven_days among known timing only.'}</p>
        <p>
          Quick: <strong>{quick.quick?.n ?? 0}</strong> / denom {quick.quick?.denominator ?? 0} · Delayed:{' '}
          <strong>{quick.delayed?.n ?? 0}</strong> · Unknown excluded: {settlement.within_seven_days?.unknown_excluded ?? '—'}
        </p>
        <p className="meta-line">
          Live pilot payment_state known: {Object.entries(settlement.payment_state || {}).filter(([k]) => k !== 'unknown').reduce((s, [, v]) => s + (v.n || 0), 0)} of{' '}
          {settlement.within_seven_days?.total_n ?? 0}. Successful/quick experiences remain visible in historical Timing positives and any live within_seven_days=yes rows.
        </p>
      </section>

      <section className="insight-block">
        <h2>Settlement methods</h2>
        <CountBars title="Payment state (live)" bucket={settlement.payment_state} />
      </section>

      <div className="charts">
        <section className="insight-block">
          <h2>User motivations</h2>
          <ul>
            {Object.entries(metrics.motivations || {})
              .filter(([k]) => k !== 'unknown')
              .sort((a, b) => (b[1].n || 0) - (a[1].n || 0))
              .slice(0, 8)
              .map(([k, v]) => (
                <li key={k}>{k} <span className="meta-line">n={v.n}/{v.denominator}</span></li>
              ))}
          </ul>
        </section>
        <section className="insight-block">
          <h2>User barriers</h2>
          <h3>Functional</h3>
          <ul>
            {Object.entries(metrics.barriers?.functional || {})
              .filter(([k]) => k !== 'unknown')
              .map(([k, v]) => (
                <li key={k}>{k} <span className="meta-line">n={v.n}/{v.denominator}</span></li>
              ))}
          </ul>
          <h3>Behavioural</h3>
          <ul>
            {Object.entries(metrics.barriers?.behavioural || {})
              .filter(([k]) => k !== 'unknown')
              .map(([k, v]) => (
                <li key={k}>{k} <span className="meta-line">n={v.n}/{v.denominator}</span></li>
              ))}
          </ul>
        </section>
      </div>

      <section className="insight-block">
        <h2>Pain point identification</h2>
        <ul>
          {pain.slice(0, 20).map((p) => (
            <li key={p.record_id + p.label}>
              <Badge kind={p.badge} />{' '}
              <button type="button" className="linkish" onClick={() => setDrawerId(p.record_id)}>{p.record_id}</button>
              {' — '}{p.label}
              {p.evidence_sample ? <blockquote>“{p.evidence_sample}”</blockquote> : null}
            </li>
          ))}
        </ul>
      </section>

      <OpportunityTable opportunities={data?.opportunities} onSelectIds={setSelectedIds} />

      <section className="insight-block">
        <h2>Evidence explorer</h2>
        <p>Drill-down list respects badge/source filters and theme/opportunity selections. Observations vs hypotheses are labelled on opportunity cards above.</p>
        {filtered.slice(0, 40).map((r) => (
          <article key={r.record_id + r.badge}>
            <div className="line">
              <button type="button" className="linkish" onClick={() => setDrawerId(r.record_id)}>{r.record_id}</button>
              <Badge kind={r.badge} />
              <span className="meta-line">{[r.source, r.sentiment, r.primary_theme].filter(Boolean).join(' / ')}</span>
            </div>
            <p>{r.summary || r.quote || 'No published summary.'}</p>
            {r.quote ? <blockquote>“{r.quote}”</blockquote> : null}
          </article>
        ))}
        {filtered.length > 40 ? <p className="meta-line">Showing 40 of {filtered.length}. Narrow filters to inspect more precisely.</p> : null}
      </section>

      <section className="insight-block">
        <h2>Methodology</h2>
        <p>
          Taxonomy {data?.taxonomy_version}. Opportunity index = 100 × Σ weight × (score−1)/4 when all six scores exist.
          Historical rows come from the published evidence snapshot; live rows from validated V2 analyses in runs.sqlite.
          Synthetic fixtures are never reportable findings.
        </p>
      </section>

      <QuoteDrawer open={Boolean(drawer)} record={drawer} onClose={() => setDrawerId(null)} />
    </div>
  )
}
