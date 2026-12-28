'use client'

import { useState } from 'react'
import Papa from 'papaparse'
import { safe } from '../../lib/analyse.mjs'

const EXAMPLES = [
  {
    label: 'Quick settle',
    text: 'We added the dinner bill on Friday. Everyone reimbursed me by Sunday.',
  },
  {
    label: 'Open balance',
    text: 'I paid cash yesterday but the group still shows my share as open.',
  },
  {
    label: 'Follow-up friction',
    text: 'I paid for lunch last week and still have not asked friends to settle because it feels awkward.',
  },
]

function downloadCsv(result) {
  const url = URL.createObjectURL(
    new Blob(
      [
        '\uFEFF' +
          Papa.unparse(
            [
              {
                contractVersion: result.contractVersion,
                promptVersion: result.promptVersion,
                schemaVersion: result.schemaVersion,
                model: result.model,
                timestamp: result.timestamp,
                ...(result.analysis_v1 || {}),
              },
            ],
            { escapeFormulae: true },
          ),
      ],
      { type: 'text/csv;charset=utf-8' },
    ),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'live-analysis.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function Row({ label, value }) {
  if (value == null || value === '' || value === 'none') return null
  return (
    <div className="kv">
      <span>{label}</span>
      <strong>{String(value)}</strong>
    </div>
  )
}

function Section({ title, children }) {
  return (
    <section className="v2-section">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function V2View({ result }) {
  const a = result.analysis
  if (!a) return null
  return (
    <div className="v2-grid">
      <Section title="Relevance">
        <Row label="Classification" value={a.relevance?.classification} />
        <Row label="Evidence type" value={a.relevance?.evidence_type} />
        <Row label="Language" value={a.relevance?.language} />
        <Row label="Product mentioned" value={a.relevance?.product_mentioned} />
        <Row label="First-hand" value={a.relevance?.firsthand} />
        <p className="body">{a.relevance?.explanation}</p>
      </Section>
      <Section title="User context">
        <Row label="Role" value={a.context?.role} />
        <Row label="Group type" value={a.context?.group_type} />
        <Row label="Group size" value={a.context?.group_size} />
        <Row label="Relationship" value={a.context?.relationship_context} />
        <Row label="Expense" value={a.context?.expense_category} />
        <Row
          label="Amount"
          value={[a.context?.expense_amount, a.context?.currency].filter(Boolean).join(' ')}
        />
      </Section>
      <Section title="Settlement journey">
        <Row label="Motivation" value={a.journey?.creation_motivation} />
        <Row label="Expected" value={a.journey?.expected_outcome} />
        <Row label="Actual behaviour" value={a.journey?.actual_behaviour} />
        <Row label="Payment method" value={a.journey?.payment_method} />
        <Row label="Workaround" value={a.journey?.workaround} />
      </Section>
      <Section title="Settlement behaviour">
        <Row label="Scope" value={a.settlement?.scope} />
        <Row label="Payment status" value={a.settlement?.payment_state} />
        <Row label="Recording status" value={a.settlement?.recording_state} />
        <Row label="Within 7 days" value={a.settlement?.within_seven_days} />
        <Row label="Delay reasons" value={a.settlement?.delay_reasons} />
        <Row label="Quick reasons" value={a.settlement?.quick_reasons} />
      </Section>
      <Section title="Pain points and behavioural insights">
        <Row label="Primary theme" value={a.discovery?.primary_theme} />
        <Row label="Pain points" value={a.discovery?.pain_points} />
        <Row label="Motivations" value={a.discovery?.motivations} />
        <Row label="Functional barriers" value={a.discovery?.functional_barriers} />
        <Row label="Behavioural barriers" value={a.discovery?.behavioural_barriers} />
        <Row label="Unmet needs" value={a.discovery?.unmet_needs} />
        <Row label="Root-cause hypothesis" value={a.discovery?.root_cause_hypothesis} />
      </Section>
      <Section title="Sentiment">
        <Row label="Sentiment" value={a.discovery?.sentiment} />
        <Row label="Severity" value={a.discovery?.severity} />
      </Section>
      <Section title="Supporting evidence">
        {(a.evidence || []).length === 0 ? (
          <p className="body">No evidence spans returned.</p>
        ) : (
          a.evidence.map((e, i) => (
            <blockquote key={i}>
              <small>{e.field}</small>
              <br />“{e.text}”
            </blockquote>
          ))
        )}
      </Section>
      <Section title="Confidence and uncertainty">
        <Row label="Confidence" value={a.review?.confidence} />
        <Row label="Reason" value={a.review?.confidence_reason} />
        <Row label="Missing information" value={a.review?.missing_information} />
        <Row label="Contradictions" value={a.review?.contradictory_information} />
        <Row label="Human review" value={a.review?.requires_human_review} />
        <Row label="Uncertainty flags" value={a.review?.uncertainty_flags} />
      </Section>
    </div>
  )
}

export default function LiveAnalyseView() {
  const [text, setText] = useState('')
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showRaw, setRaw] = useState(false)
  const len = text.length

  async function analyse() {
    setBusy(true)
    setResult(null)
    setRaw(false)
    try {
      const r = await fetch('/api/analyse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, version: 'v2', synthetic: true }),
      })
      setResult(await r.json())
    } catch {
      setResult({ error: 'Request failed.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p className="body" style={{ marginTop: 8 }}>
        Public visitors can analyse one anonymised observation at a time. No login or passcode. The server holds
        the Groq key and applies rate and daily free-quota limits. Historical coded evidence stays available even
        when live AI is temporarily off. Bulk research processing is not available here.
      </p>

      <div className="line">
        {EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            className="chip"
            disabled={busy}
            onClick={() => {
              setText(ex.text)
              setResult(null)
            }}
          >
            {ex.label}
          </button>
        ))}
      </div>

      <section className="card">
        <label htmlFor="live-feedback" className="title-section">
          Feedback text
        </label>
        <textarea
          id="live-feedback"
          maxLength={1200}
          disabled={busy}
          placeholder="Paste anonymised feedback (8–1,200 characters)"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setResult(null)
          }}
        />
        <div className="line">
          <span className="caption">{len} / 1200</span>
          <button type="button" disabled={busy} onClick={() => { setText(''); setResult(null) }}>
            Clear
          </button>
          <button type="button" className="primary" disabled={!safe(text) || busy} onClick={analyse}>
            {busy ? 'Analysing…' : 'Analyse'}
          </button>
        </div>
        {busy ? (
          <div aria-live="polite" aria-busy="true">
            <div className="skeleton" style={{ width: '80%' }} />
            <div className="skeleton" style={{ width: '60%' }} />
            <div className="skeleton" style={{ width: '70%' }} />
          </div>
        ) : null}
      </section>

      {result ? (
        <article className="card">
          {result.error ? (
            <p className="error-banner">
              {result.error}
              {result.quarantined ? ' · Output quarantined for review.' : ''}
              {result.quota_exhausted ? ' · Live AI temporarily unavailable.' : ''}
              {result.contractVersion ? ` · contract ${result.contractVersion}` : ''}
            </p>
          ) : (
            <>
              <p className="meta-line">
                Contract {result.contractVersion || 'v2'} · prompt {result.promptVersion || '?'} · schema{' '}
                {result.schemaVersion || '?'} · model {result.model || '?'}
                {result.synthetic ? ' · synthetic fixture label' : ''}
              </p>
              {result.analysis?.relevance ? <V2View result={result} /> : <p className="body">No structured analysis returned.</p>}
            </>
          )}
          <details open={showRaw} onToggle={(e) => setRaw(e.target.open)}>
            <summary>Raw JSON</summary>
            <pre>{JSON.stringify(result, null, 2)}</pre>
          </details>
          {result.analysis && !result.error ? (
            <button type="button" onClick={() => downloadCsv(result)}>
              Export V1-compatible CSV
            </button>
          ) : null}
        </article>
      ) : null}
    </div>
  )
}
