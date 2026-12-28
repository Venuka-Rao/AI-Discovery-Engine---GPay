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
      <Section title="Is this on-topic?">
        <Row label="Verdict" value={a.relevance?.classification} />
        <Row label="Kind of evidence" value={a.relevance?.evidence_type} />
        <Row label="Language" value={a.relevance?.language} />
        <Row label="App mentioned" value={a.relevance?.product_mentioned} />
        <Row label="First-hand experience?" value={a.relevance?.firsthand} />
        <p className="body">{a.relevance?.explanation}</p>
      </Section>
      <Section title="Who and what">
        <Row label="Role" value={a.context?.role} />
        <Row label="Group type" value={a.context?.group_type} />
        <Row label="Group size" value={a.context?.group_size} />
        <Row label="Relationship" value={a.context?.relationship_context} />
        <Row label="Expense type" value={a.context?.expense_category} />
        <Row
          label="Amount"
          value={[a.context?.expense_amount, a.context?.currency].filter(Boolean).join(' ')}
        />
      </Section>
      <Section title="How they tried to settle">
        <Row label="Why they started" value={a.journey?.creation_motivation} />
        <Row label="What they expected" value={a.journey?.expected_outcome} />
        <Row label="What they actually did" value={a.journey?.actual_behaviour} />
        <Row label="How they paid" value={a.journey?.payment_method} />
        <Row label="Workaround" value={a.journey?.workaround} />
      </Section>
      <Section title="Did money move?">
        <Row label="Whose share" value={a.settlement?.scope} />
        <Row label="Payment status" value={a.settlement?.payment_state} />
        <Row label="Logged in an app?" value={a.settlement?.recording_state} />
        <Row label="Within ~7 days?" value={a.settlement?.within_seven_days} />
        <Row label="Why it was slow" value={a.settlement?.delay_reasons} />
        <Row label="Why it was quick" value={a.settlement?.quick_reasons} />
      </Section>
      <Section title="What we can learn">
        <Row label="Main theme" value={a.discovery?.primary_theme} />
        <Row label="Pain points" value={a.discovery?.pain_points} />
        <Row label="Motivations" value={a.discovery?.motivations} />
        <Row label="Product / UX blockers" value={a.discovery?.functional_barriers} />
        <Row label="People / social blockers" value={a.discovery?.behavioural_barriers} />
        <Row label="Unmet needs" value={a.discovery?.unmet_needs} />
        <Row label="Possible root cause" value={a.discovery?.root_cause_hypothesis} />
      </Section>
      <Section title="Tone">
        <Row label="Sentiment" value={a.discovery?.sentiment} />
        <Row label="How severe" value={a.discovery?.severity} />
      </Section>
      <Section title="Supporting excerpts">
        {(a.evidence || []).length === 0 ? (
          <p className="body">No quote snippets returned.</p>
        ) : (
          a.evidence.map((e, i) => (
            <blockquote key={i}>
              <small>{e.field}{result.linkedFields?.includes(e.field) ? ' · linked by the app' : ''}</small>
              <br />“{e.text}”
            </blockquote>
          ))
        )}
      </Section>
      <Section title="How sure is the AI?">
        <Row label="Confidence" value={a.review?.confidence} />
        <Row label="Why" value={a.review?.confidence_reason} />
        <Row label="What’s missing" value={a.review?.missing_information} />
        <Row label="Contradictions" value={a.review?.contradictory_information} />
        <Row label="Needs a human look?" value={a.review?.requires_human_review} />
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
    <div className="stack">
      <p className="page-lead">
        Paste one anonymised comment and see how the AI structures it. No login or passcode. The API key stays on the
        server; free-tier limits apply. If live AI is busy or offline, the rest of the research site still works. Bulk
        processing is not available here.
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
          Paste a comment
        </label>
        <textarea
          id="live-feedback"
          maxLength={1200}
          disabled={busy}
          placeholder="Paste one anonymised comment (8–1,200 characters)"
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
            {busy ? 'Working…' : 'Run AI'}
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
            <p className="error-banner" role="alert">
              {result.error}
              {result.quarantined ? ' Try Run AI again. You can keep your original wording.' : ''}
              {result.quota_exhausted ? ' · Live AI is temporarily unavailable (free-tier limit).' : ''}

            </p>
          ) : (
            <>
              <p className="meta-line">
                Format {result.contractVersion || 'v2'} · model {result.model || '?'}
                {result.synthetic ? ' · marked as a test run' : ''}
              </p>
              {result.analysis?.relevance ? (
                <V2View result={result} />
              ) : (
                <p className="body">The AI did not return a usable structure.</p>
              )}
            </>
          )}
          <details open={showRaw} onToggle={(e) => setRaw(e.target.open)}>
            <summary>Show technical details (JSON)</summary>
            <pre>{JSON.stringify(result, null, 2)}</pre>
          </details>
          {result.analysis && !result.error ? (
            <button type="button" onClick={() => downloadCsv(result)}>
              Download spreadsheet (CSV)
            </button>
          ) : null}
        </article>
      ) : null}
    </div>
  )
}
