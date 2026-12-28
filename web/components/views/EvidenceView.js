'use client'
import {Explorer} from '../Study.js'

import { useMemo, useState } from 'react'
import Papa from 'papaparse'
import Badge from '../Badge.js'
import DoughnutChart from '../charts/DoughnutChart.js'
import HBarChart from '../charts/HBarChart.js'
import QuoteDrawer from '../QuoteDrawer.js'

function download(items) {
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + Papa.unparse(items, { escapeFormulae: true })], {
      type: 'text/csv;charset=utf-8',
    }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'discovery.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function mergeEvidence(historical, insightRecords) {
  const byId = new Map()
  for (const r of historical || []) {
    byId.set(r.id, {
      record_id: r.id,
      source: r.source,
      context: r.context,
      theme: r.theme,
      sentiment: r.sentiment,
      summary: r.summary,
      quote: r.quote,
      url: r.url,
      badge: 'historical',
      primary_theme: r.theme,
    })
  }
  for (const r of insightRecords || []) {
    const prev = byId.get(r.record_id)
    byId.set(r.record_id, {
      ...prev,
      ...r,
      theme: r.primary_theme || prev?.theme,
      url: prev?.url || r.url,
    })
  }
  return [...byId.values()].map(r=>({...r,sentiment:r.sentiment?.toLowerCase()}))
}

export default function EvidenceView({ evidenceRows, insights, stats }) {
  const list = useMemo(
    () => mergeEvidence(evidenceRows, insights?.records),
    [evidenceRows, insights?.records],
  )
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState({})
  const [n, setN] = useState(16)
  const [drawerId, setDrawer] = useState(null)
  const fields = ['source', 'badge', 'theme', 'sentiment']

  const shown = list.filter(
    (r) =>
      fields.every((k) => !filters[k] || filters[k] === r[k]) &&
      Object.values(r).join(' ').toLowerCase().includes(q.toLowerCase()),
  )

  const themeCounts = {}
  const sentCounts = {}
  for (const r of shown) {
    if (r.theme) themeCounts[r.theme] = (themeCounts[r.theme] || 0) + 1
    if (r.sentiment) sentCounts[r.sentiment] = (sentCounts[r.sentiment] || 0) + 1
  }

  const drawer = list.find((r) => r.record_id === drawerId)

  return (
    <div className="stack">
      <p className="page-lead">
        Browse the published examples ({list.length.toLocaleString('en-IN')} rows) drawn from{' '}
        {(stats?.total || 0).toLocaleString('en-IN')} collected records. Search, filter, and open the original post.
        This is not a settlement success rate — and private research files stay offline.
      </p>
      <Explorer/>
      <h2>Original evidence · {list.length} unique records</h2> 

      <div className="line">
        <input
          aria-label="Search"
          placeholder="Search text or ID"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {fields.map((k) => (
          <select
            aria-label={k}
            key={k}
            value={filters[k] || ''}
            onChange={(e) => setFilters({ ...filters, [k]: e.target.value })}
          >
            <option value="">All · {k}</option>
            {[...new Set(list.map((r) => r[k]).filter(Boolean))].sort().map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        ))}
        <button
          type="button"
          onClick={() => {
            setFilters({})
            setQ('')
            setN(16)
          }}
        >
          Reset filters
        </button>
      </div>

      <div className="grid-2">
        <HBarChart
          title="Themes in what you’re viewing"
          items={Object.entries(themeCounts)
            .map(([label, value]) => ({ label, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 10)}
        />
        <DoughnutChart
          title="Sentiment in what you’re viewing"
          items={Object.entries(sentCounts).map(([label, value]) => ({ label, value }))}
        />
      </div>

      <div className="line">
        <h2 className="title-section" style={{ margin: 0 }}>
          {shown.length.toLocaleString('en-IN')} of {list.length.toLocaleString('en-IN')} examples
        </h2>
        <button type="button" disabled={!shown.length} onClick={() => download(shown)}>
          Download this list
        </button>
      </div>

      {shown.slice(0, n).map((r) => (
        <article className="card" key={r.record_id + (r.badge || '')}>
          <div className="line" style={{ marginTop: 0 }}>
            <button type="button" className="linkish" onClick={() => setDrawer(r.record_id)}>
              {r.record_id}
            </button>
            <Badge kind={r.badge || 'historical'} />
            <span className="meta-line">{[r.source, r.context, r.theme, r.sentiment].filter(Boolean).join(' · ')}</span>
          </div>
          <p className="body">{r.summary || 'No published summary.'}</p>
          {r.quote ? <blockquote>“{r.quote}”</blockquote> : null}
          {r.url ? (
            <a target="_blank" rel="noopener noreferrer" href={r.url}>
              View original
            </a>
          ) : null}
        </article>
      ))}
      {shown.length > n ? (
        <button type="button" onClick={() => setN(n + 25)}>
          Show more
        </button>
      ) : null}

      <QuoteDrawer open={Boolean(drawer)} record={drawer} onClose={() => setDrawer(null)} />
    </div>
  )
}
