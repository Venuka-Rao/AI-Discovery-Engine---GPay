'use client'

const LABELS = {
  historical: 'Hand-reviewed',
  live: 'Live AI',
  partial: 'Incomplete AI',
  synthetic: 'Test example',
}

export default function Badge({ kind }) {
  const k = String(kind || 'historical').toLowerCase()
  return <span className={`badge badge-${k}`}>{LABELS[k] || kind}</span>
}
