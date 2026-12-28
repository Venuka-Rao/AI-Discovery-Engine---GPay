'use client'

/** steps: [{ label, value, note? }] */
export default function FunnelChart({ steps, title, note }) {
  const rows = (steps || []).filter((s) => s && typeof s.value === 'number')
  if (!rows.length) {
    return (
      <section className="card">
        {title ? <h2 className="title-section">{title}</h2> : null}
        <div className="empty-state">Insufficient data for this funnel.</div>
      </section>
    )
  }
  const max = Math.max(...rows.map((s) => s.value), 1)

  return (
    <section className="card">
      {title ? <h2 className="title-section">{title}</h2> : null}
      {note ? <p className="meta-line">{note}</p> : null}
      <div style={{ display: 'grid', gap: 10 }}>
        {rows.map((s, i) => {
          const pct = Math.max(28, (s.value / max) * 100)
          return (
            <div key={s.label}>
              <div className="line" style={{ margin: '0 0 4px' }}>
                <strong style={{ fontSize: '0.875rem' }}>{s.label}</strong>
                <span className="meta-line" style={{ marginLeft: 'auto' }}>
                  {s.value.toLocaleString('en-IN')}
                </span>
              </div>
              <div
                style={{
                  height: 28,
                  width: `${pct}%`,
                  margin: '0 auto',
                  borderRadius: 8,
                  background: 'var(--color-primary)',
                  opacity: 1 - i * 0.08,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--color-on-primary)',
                  fontSize: 12,
                  fontWeight: 500,
                }}
                title={s.note || `${s.label}: ${s.value}`}
              >
                {s.value.toLocaleString('en-IN')}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
