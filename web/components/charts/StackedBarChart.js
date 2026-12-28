'use client'

const COLORS = ['var(--color-chart-1)', 'var(--color-chart-2)', 'var(--color-chart-3)', 'var(--color-chart-4)']

/** series: [{ label, values: { [category]: number } }] categories: string[] */
export default function StackedBarChart({ categories, series, title, note }) {
  const cats = categories || []
  const rows = series || []
  const totals = cats.map((c) => rows.reduce((s, r) => s + Number(r.values?.[c] || 0), 0))
  const max = Math.max(...totals, 1)
  if (!cats.length || !rows.length || max <= 0) {
    return (
      <section className="card">
        {title ? <h2 className="title-section">{title}</h2> : null}
        <div className="empty-state">Insufficient data for this comparison.</div>
      </section>
    )
  }

  const height = 160
  const width = 420
  const pad = 32
  const barW = Math.min(48, (width - pad * 2) / cats.length - 12)

  return (
    <section className="card">
      {title ? <h2 className="title-section">{title}</h2> : null}
      {note ? <p className="meta-line">{note}</p> : null}
      <svg className="chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title || 'Stacked bar'}>
        {cats.map((cat, i) => {
          const x = pad + i * ((width - pad * 2) / cats.length) + 8
          let y = height - 28
          return (
            <g key={cat}>
              {rows.map((r, ri) => {
                const v = Number(r.values?.[cat] || 0)
                const h = (v / max) * (height - 48)
                y -= h
                return (
                  <rect key={r.label} x={x} y={y} width={barW} height={Math.max(h, 0)} fill={COLORS[ri % COLORS.length]}>
                    <title>{`${cat} · ${r.label}: ${v}`}</title>
                  </rect>
                )
              })}
              <text x={x + barW / 2} y={height - 10} textAnchor="middle" fontSize="10" fill="currentColor">
                {String(cat).slice(0, 10)}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="chart-legend">
        {rows.map((r, i) => (
          <span key={r.label}>
            <i className="swatch" style={{ background: COLORS[i % COLORS.length] }} />
            {r.label}
          </span>
        ))}
      </div>
    </section>
  )
}
