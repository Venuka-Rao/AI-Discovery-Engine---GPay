'use client'

const COLORS = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
  'var(--color-chart-6)',
]

/** items: [{ label, value }] */
export default function HBarChart({ items, title, note, denominator }) {
  const rows = (items || []).filter((d) => d && d.value > 0)
  if (!rows.length) {
    return (
      <section className="card">
        {title ? <h2 className="title-section">{title}</h2> : null}
        <div className="empty-state">Insufficient data for this chart.</div>
      </section>
    )
  }
  const max = Math.max(...rows.map((d) => d.value), 1)
  const height = Math.max(120, rows.length * 28 + 24)
  const width = 420
  const left = 120
  const barW = width - left - 48

  return (
    <section className="card">
      {title ? <h2 className="title-section">{title}</h2> : null}
      {note ? <p className="meta-line">{note}</p> : null}
      {denominator != null ? (
        <p className="meta-line">Known responses · {denominator.toLocaleString('en-IN')}</p>
      ) : null}
      <svg className="chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title || 'Bar chart'}>
        {rows.map((d, i) => {
          const y = 12 + i * 28
          const w = (d.value / max) * barW
          return (
            <g key={d.label}>
              <title>{`${d.label}: ${d.value}`}</title>
              <text x={0} y={y + 12} fontSize="11" fill="currentColor">
                {String(d.label).slice(0, 18)}
              </text>
              <rect x={left} y={y} width={Math.max(w, 2)} height={16} rx={4} fill={COLORS[i % COLORS.length]} />
              <text x={left + w + 6} y={y + 12} fontSize="11" fill="currentColor">
                {d.value}
              </text>
            </g>
          )
        })}
      </svg>
    </section>
  )
}

export function bucketToItems(bucket) {
  if (!bucket || typeof bucket !== 'object') return []
  return Object.entries(bucket)
    .filter(([k]) => k !== 'unknown' && k !== 'unknown_count')
    .map(([k, v]) => ({ label: k, value: typeof v === 'object' ? Number(v.n || 0) : Number(v || 0) }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value)
}

export function bucketDenom(bucket) {
  if (!bucket || typeof bucket !== 'object') return null
  for (const [k, v] of Object.entries(bucket)) {
    if (k === 'unknown') continue
    if (typeof v === 'object' && v.denominator != null) return v.denominator
  }
  return null
}
