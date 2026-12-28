'use client'

/** opportunities with scores.frequency and scores.severity when ranked */
export default function OpportunityMatrix({ opportunities, title }) {
  const ranked = (opportunities || []).filter(
    (o) => o.ranked && o.scores?.frequency != null && o.scores?.severity != null,
  )
  if (!ranked.length) {
    return (
      <section className="card">
        {title ? <h2 className="title-section">{title}</h2> : null}
        <div className="empty-state">
          No ranked opportunities with frequency and severity scores yet. Unranked items stay in the table below.
        </div>
      </section>
    )
  }

  const size = 280
  const pad = 36

  return (
    <section className="card">
      {title ? <h2 className="title-section">{title}</h2> : null}
      <p className="meta-line">Axes: frequency (1–5) × severity (1–5). Only ranked opportunities plotted.</p>
      <svg className="chart-svg" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={title || 'Opportunity matrix'}>
        <rect x={pad} y={pad} width={size - pad * 2} height={size - pad * 2} fill="var(--color-elevated)" rx="8" />
        {[1, 2, 3, 4, 5].map((n) => {
          const x = pad + ((n - 1) / 4) * (size - pad * 2)
          const y = size - pad - ((n - 1) / 4) * (size - pad * 2)
          return (
            <g key={n}>
              <line x1={x} y1={pad} x2={x} y2={size - pad} stroke="var(--color-border)" strokeWidth="1" />
              <line x1={pad} y1={y} x2={size - pad} y2={y} stroke="var(--color-border)" strokeWidth="1" />
            </g>
          )
        })}
        <text x={size / 2} y={size - 8} textAnchor="middle" fontSize="11" fill="currentColor">
          Frequency →
        </text>
        <text
          x={12}
          y={size / 2}
          textAnchor="middle"
          fontSize="11"
          fill="currentColor"
          transform={`rotate(-90 12 ${size / 2})`}
        >
          Severity →
        </text>
        {ranked.map((o) => {
          const fx = pad + ((Number(o.scores.frequency) - 1) / 4) * (size - pad * 2)
          const fy = size - pad - ((Number(o.scores.severity) - 1) / 4) * (size - pad * 2)
          return (
            <g key={o.opportunity_id}>
              <circle cx={fx} cy={fy} r={8} fill="var(--color-primary)">
                <title>{`${o.opportunity_id} ${o.title || ''} · index ${o.priority_index}`}</title>
              </circle>
              <text x={fx + 10} y={fy + 4} fontSize="10" fill="currentColor">
                {o.opportunity_id}
              </text>
            </g>
          )
        })}
      </svg>
    </section>
  )
}
