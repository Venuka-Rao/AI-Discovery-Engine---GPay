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
        Ideas worth investigating next. A score only appears when we have enough evidence on every scoring factor. No
        score = <strong>not ranked yet</strong> (not “bad”). Scores guide research priority — they do not promise
        revenue or conversion lift.
      </p>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <OpportunityMatrix title="Where scored ideas sit" opportunities={opportunities} />
        <section className="card">
          <h2 className="title-section">At a glance</h2>
          <p className="kpi-value">{ranked.length}</p>
          <p className="caption">Scored for priority</p>
          <p className="kpi-value" style={{ marginTop: 12 }}>
            {unranked.length}
          </p>
          <p className="caption">Not scored yet (missing evidence)</p>
        </section>
      </div>

      <div className="grid-2">
        {ranked.map((o) => (
          <article key={o.opportunity_id} className="card opp-ranked">
            <h2 className="title-section">
              {o.opportunity_id} · {o.title}
            </h2>
            <p className="meta-line">Priority score {o.priority_index}</p>
            <p className="caption">What we saw</p>
            <p className="body">{o.observation}</p>
            <p className="caption">What we think it might mean</p>
            <p className="body">{o.hypothesis}</p>
            {o.root_cause_hypothesis ? (
              <>
                <p className="caption">Possible root cause</p>
                <p className="body">{o.root_cause_hypothesis}</p>
              </>
            ) : null}
            <p className="meta-line">
              How often {o.scores?.frequency ?? '—'} · How painful {o.scores?.severity ?? '—'} · How sure we are{' '}
              {o.scores?.confidence ?? '—'}
            </p>
            <button type="button" className="linkish" onClick={() => setSelectedIds(o.supporting_ids || [])}>
              Show quotes behind this ({(o.supporting_ids || []).length})
            </button>
          </article>
        ))}
      </div>

      <h2 className="title-section">Ideas not scored yet</h2>
      <div className="grid-2">
        {unranked.map((o) => (
          <article key={o.opportunity_id} className="card opp-unranked">
            <h3 className="title-section">
              {o.opportunity_id} · {o.title}
            </h3>
            <p className="meta-line">Needs more evidence before we can score it</p>
            <p className="caption">What we saw</p>
            <p className="body">{o.observation}</p>
            <p className="caption">What we think it might mean</p>
            <p className="body">{o.hypothesis}</p>
            <p className="meta-line">
              Still to fill in:{' '}
              {o.research_gap || o.falsifying_question || 'Link to a clear success metric, then finish the remaining scores.'}
            </p>
            <button type="button" className="linkish" onClick={() => setSelectedIds(o.supporting_ids || [])}>
              Quotes behind this ({(o.supporting_ids || []).length})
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
