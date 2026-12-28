'use client'

export default function Funnel({ funnel }) {
  if (!funnel) return null
  const steps = [
    ['Imported', funnel.imported_records],
    ['Candidates', funnel.historical_candidates || funnel.fresh_screen_candidates],
    ['Approved', funnel.approved_for_inference],
    ['Live analysed', funnel.with_live_analysis],
    ['Reportable live', funnel.reportable_live]
  ]
  const max = Math.max(...steps.map(([, n]) => Number(n) || 0), 1)
  return (
    <section className="insight-block">
      <h2>Data processing funnel</h2>
      <p>Local SQLite counts only. Live analysis is deduplicated by record.</p>
      {steps.map(([label, n]) => (
        <div className="bar" key={label}>
          {label}
          <progress value={Number(n) || 0} max={max} />
          <strong>{Number(n || 0).toLocaleString('en-IN')}</strong>
        </div>
      ))}
      {funnel.notes ? <p className="meta-line">{funnel.notes}</p> : null}
    </section>
  )
}
