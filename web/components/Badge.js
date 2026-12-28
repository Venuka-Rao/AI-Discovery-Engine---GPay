'use client'

const LABELS = {
  historical: 'Historical',
  live: 'Live AI',
  partial: 'Partial',
  synthetic: 'Synthetic'
}

export default function Badge({ kind }) {
  const k = String(kind || 'historical').toLowerCase()
  return <span className={`badge badge-${k}`}>{LABELS[k] || kind}</span>
}
