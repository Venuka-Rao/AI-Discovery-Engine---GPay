'use client'

import Badge from './Badge.js'

export default function QuoteDrawer({ open, onClose, record }) {
  if (!open || !record) return null
  return (
    <aside className="quote-drawer" role="dialog" aria-label="Evidence detail">
      <div className="line">
        <h3>{record.record_id}</h3>
        <Badge kind={record.badge} />
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <p className="meta-line">
        {[record.source, record.sentiment, record.primary_theme].filter(Boolean).join(' · ')}
      </p>
      {record.summary ? <p>{record.summary}</p> : null}
      {record.quote ? <blockquote>“{record.quote}”</blockquote> : null}
      {(record.evidence_spans || []).length > 0 ? (
        <div>
          <h4>Verified spans</h4>
          {record.evidence_spans.map((e, i) => (
            <blockquote key={i}>
              <small>{e.field}</small>
              <br />“{e.text}”
            </blockquote>
          ))}
        </div>
      ) : (
        <p className="meta-line">No published evidence spans for this ID.</p>
      )}
    </aside>
  )
}
