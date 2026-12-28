'use client'

const COLORS = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
  'var(--color-chart-6)',
]

function polar(cx, cy, r, angle) {
  const a = ((angle - 90) * Math.PI) / 180
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
}

function arcPath(cx, cy, r, start, end) {
  const [x1, y1] = polar(cx, cy, r, end)
  const [x0, y0] = polar(cx, cy, r, start)
  const large = end - start > 180 ? 1 : 0
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`
}

/** items: [{ label, value }] */
export default function DoughnutChart({ items, title, note }) {
  const rows = (items || []).filter((d) => d && d.value > 0)
  const total = rows.reduce((s, d) => s + d.value, 0)
  if (!rows.length || total <= 0) {
    return (
      <section className="card">
        {title ? <h2 className="title-section">{title}</h2> : null}
        <div className="empty-state">Insufficient data for this chart.</div>
      </section>
    )
  }

  const cx = 90
  const cy = 90
  const r = 70
  let angle = 0
  const slices = rows.map((d, i) => {
    const sweep = (d.value / total) * 360
    const start = angle
    const end = angle + sweep
    angle = end
    return { ...d, start, end, color: COLORS[i % COLORS.length], pct: Math.round((d.value / total) * 1000) / 10 }
  })

  return (
    <section className="card">
      {title ? <h2 className="title-section">{title}</h2> : null}
      {note ? <p className="meta-line">{note}</p> : null}
      <p className="meta-line">Sample size {total.toLocaleString('en-IN')}</p>
      <svg className="chart-svg" viewBox="0 0 180 180" role="img" aria-label={title || 'Doughnut chart'}>
        {slices.map((s) =>
          s.end - s.start >= 359.9 ? (
            <circle key={s.label} cx={cx} cy={cy} r={r} fill="none" stroke={s.color} strokeWidth="28">
              <title>{`${s.label}: ${s.value} (${s.pct}%)`}</title>
            </circle>
          ) : (
            <path
              key={s.label}
              d={arcPath(cx, cy, r, s.start, s.end)}
              fill="none"
              stroke={s.color}
              strokeWidth="28"
            >
              <title>{`${s.label}: ${s.value} (${s.pct}%)`}</title>
            </path>
          ),
        )}
        <circle cx={cx} cy={cy} r={48} fill="var(--color-surface)" />
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize="14" fontWeight="500" fill="currentColor">
          {total.toLocaleString('en-IN')}
        </text>
      </svg>
      <div className="chart-legend">
        {slices.map((s) => (
          <span key={s.label}>
            <i className="swatch" style={{ background: s.color }} />
            {s.label} {s.pct}%
          </span>
        ))}
      </div>
    </section>
  )
}
