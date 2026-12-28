'use client'

export default function OpportunityTable({ opportunities, onSelectIds }) {
  const rows = [...(opportunities || [])].sort((a, b) => {
    if (a.ranked && !b.ranked) return -1
    if (!a.ranked && b.ranked) return 1
    return (b.priority_index || 0) - (a.priority_index || 0)
  })
  return (
    <section className="card">
      <h2 className="title-section">Full list of ideas</h2>
      <p>
        Priority score weights what we care about most: how often it shows up (20%), how painful it is (20%), whether it
        ties to a clear product metric (25%), whether product changes could help (15%), how confident we are (10%), and
        whether sources agree (10%). Missing any of those → not scored yet. “Even weights” is a sanity check if every
        factor counted the same.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Idea</th>
              <th>Priority</th>
              <th>Even weights</th>
              <th>Quotes</th>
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
                  <div className="meta-line">What we think: {o.hypothesis}</div>
                </td>
                <td>{o.ranked ? o.priority_index : '—'}</td>
                <td>{o.priority_index_equal_weights ?? '—'}</td>
                <td>{(o.supporting_ids || []).length}</td>
                <td>{o.ranked ? 'Scored' : 'Not scored yet'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
