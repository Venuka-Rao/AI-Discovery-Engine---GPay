'use client'

export default function OpportunityTable({ opportunities, onSelectIds }) {
  const rows = [...(opportunities || [])].sort((a, b) => {
    if (a.ranked && !b.ranked) return -1
    if (!a.ranked && b.ranked) return 1
    return (b.priority_index || 0) - (a.priority_index || 0)
  })
  return (
    <section className="card">
      <h2 className="title-section">Opportunity ranking</h2>
      <p>
        Scores use PRD weights (frequency 20%, severity 20%, metric link 25%, product influence 15%,
        confidence 10%, source consistency 10%). Missing dimensions stay unranked. Equal-weight order is shown for sensitivity.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Title</th>
              <th>Index</th>
              <th>Equal wt</th>
              <th>Support n</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <tr key={o.opportunity_id}>
                <td>
                  <button type="button" className="linkish" onClick={() => onSelectIds?.(o.supporting_ids || [])}>
                    {o.opportunity_id}
                  </button>
                </td>
                <td>
                  <strong>{o.title}</strong>
                  <div className="meta-line">{o.observation}</div>
                  <div className="meta-line">Hypothesis: {o.hypothesis}</div>
                </td>
                <td>{o.ranked ? o.priority_index : '—'}</td>
                <td>{o.priority_index_equal_weights ?? '—'}</td>
                <td>{(o.supporting_ids || []).length}</td>
                <td>{o.ranked ? 'Ranked' : 'Unranked'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
