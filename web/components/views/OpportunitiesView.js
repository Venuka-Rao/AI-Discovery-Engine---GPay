'use client'

import { useState } from 'react'
import OpportunityMatrix from '../charts/OpportunityMatrix.js'
import OpportunityTable from '../OpportunityTable.js'
import QuoteDrawer from '../QuoteDrawer.js'

export default function OpportunitiesView({ insights }) {
  const [selectedIds, setSelectedIds] = useState(null)
  const [drawerId, setDrawerId] = useState(null)
  const opportunities = insights?.opportunities || []
  const byId = Object.fromEntries((insights?.records || []).map((r) => [r.record_id, r]))
  const ranked = opportunities.filter((o) => o.ranked)
  const unranked = opportunities.filter((o) => !o.ranked)
  const focused = selectedIds
    ? (insights?.records || []).filter((r) => selectedIds.includes(r.record_id))
    : []

  return (
    <div>
      <p className="body" style={{ marginTop: 8 }}>
        Scores use PRD weights. Missing dimensions stay <strong>unranked</strong> — rankings are investigation
        priorities, not predicted business uplift.
      </p>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <OpportunityMatrix title="Ranked opportunity matrix" opportunities={opportunities} />
        <section className="card">
          <h2 className="title-section">Coverage</h2>
          <p className="kpi-value">{ranked.length}</p>
          <p className="caption">Ranked</p>
          <p className="kpi-value" style={{ marginTop: 12 }}>
            {unranked.length}
          </p>
          <p className="caption">Unranked (incomplete scores)</p>
        </section>
      </div>

      <div className="grid-2">
        {ranked.map((o) => (
          <article key={o.opportunity_id} className="card opp-ranked">
            <h2 className="title-section">
              {o.opportunity_id} · {o.title}
            </h2>
            <p className="meta-line">Priority index {o.priority_index}</p>
            <p className="caption">Observation</p>
            <p className="body">{o.observation}</p>
            <p className="caption">Hypothesis</p>
            <p className="body">{o.hypothesis}</p>
            {o.root_cause_hypothesis ? (
              <>
                <p className="caption">Root-cause hypothesis</p>
                <p className="body">{o.root_cause_hypothesis}</p>
              </>
            ) : null}
            <p className="meta-line">
              Frequency {o.scores?.frequency ?? '—'} · Severity {o.scores?.severity ?? '—'} · Confidence{' '}
              {o.scores?.confidence ?? '—'}
            </p>
            <button type="button" className="linkish" onClick={() => setSelectedIds(o.supporting_ids || [])}>
              Show supporting IDs ({(o.supporting_ids || []).length})
            </button>
          </article>
        ))}
      </div>

      <h2 className="title-section">Unranked opportunities</h2>
      <div className="grid-2">
        {unranked.map((o) => (
          <article key={o.opportunity_id} className="card opp-unranked">
            <h3 className="title-section">
              {o.opportunity_id} · {o.title}
            </h3>
            <p className="meta-line">Unranked — incomplete scoring dimensions</p>
            <p className="caption">Observation</p>
            <p className="body">{o.observation}</p>
            <p className="caption">Hypothesis</p>
            <p className="body">{o.hypothesis}</p>
            <p className="meta-line">Research gap: {o.research_gap || o.falsifying_question || 'Complete metric_link and related scores before ranking.'}</p>
            <button type="button" className="linkish" onClick={() => setSelectedIds(o.supporting_ids || [])}>
              Supporting IDs ({(o.supporting_ids || []).length})
            </button>
          </article>
        ))}
      </div>

      <OpportunityTable opportunities={opportunities} onSelectIds={setSelectedIds} />

      {focused.length ? (
        <section className="card">
          <div className="line">
            <h2 className="title-section">Supporting evidence</h2>
            <button type="button" onClick={() => setSelectedIds(null)}>
              Clear selection
            </button>
          </div>
          {focused.map((r) => (
            <article key={r.record_id} style={{ marginBottom: 10 }}>
              <button type="button" className="linkish" onClick={() => setDrawerId(r.record_id)}>
                {r.record_id}
              </button>
              <p className="body">{r.summary || r.quote}</p>
            </article>
          ))}
        </section>
      ) : null}

      <QuoteDrawer open={Boolean(drawerId && byId[drawerId])} record={byId[drawerId]} onClose={() => setDrawerId(null)} />
    </div>
  )
}
