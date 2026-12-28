import { enums, schema } from './schema.mjs'
import { isExactSpan, parseHours, sevenDayFromHours } from './normalise.mjs'

const ASSERTED_UNKNOWN = new Set(['unknown', 'none', 'n/a', 'na', ''])

function isObj(x) {
  return x && typeof x === 'object' && !Array.isArray(x)
}

function checkEnum(value, list) {
  return typeof value === 'string' && list.includes(value)
}

function checkString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function walkSchema(node, value, path, errors) {
  if (!node) return
  if (node.type === 'object') {
    if (!isObj(value)) {
      errors.push(`${path}: expected object`)
      return
    }
    for (const key of node.required || []) {
      if (!(key in value)) errors.push(`${path}.${key}: missing`)
    }
    for (const key of Object.keys(value)) {
      if (!node.properties?.[key]) errors.push(`${path}.${key}: unexpected`)
    }
    for (const [key, child] of Object.entries(node.properties || {})) {
      if (key in value) walkSchema(child, value[key], `${path}.${key}`, errors)
    }
    return
  }
  if (node.type === 'array') {
    if (!Array.isArray(value)) {
      errors.push(`${path}: expected array`)
      return
    }
    value.forEach((item, i) => walkSchema(node.items, item, `${path}[${i}]`, errors))
    return
  }
  if (node.type === 'string') {
    if (!checkString(value) && value !== '') {
      // allow empty only if somehow present; we require non-empty via checkString for required fields
      if (typeof value !== 'string') errors.push(`${path}: expected string`)
    }
    if (node.enum && !node.enum.includes(value)) {
      errors.push(`${path}: invalid enum ${value}`)
    }
  }
}

/** Critical asserted fields that require an exact evidence span when not unknown. */
const EVIDENCE_REQUIRED_WHEN_ASSERTED = [
  ['settlement.payment_state', (a) => a.settlement?.payment_state],
  ['settlement.within_seven_days', (a) => a.settlement?.within_seven_days],
  ['settlement.scope', (a) => a.settlement?.scope],
  ['relevance.classification', (a) => a.relevance?.classification],
  ['discovery.primary_theme', (a) => a.discovery?.primary_theme]
]

function needsEvidence(value) {
  if (value == null) return false
  const v = String(value).trim().toLowerCase()
  if (ASSERTED_UNKNOWN.has(v)) return false
  if (v === 'other') return false
  return true
}

function evidenceCovers(analysis, fieldPath) {
  const items = Array.isArray(analysis.evidence) ? analysis.evidence : []
  const aliases = new Set([
    fieldPath,
    fieldPath.split('.').pop(),
    fieldPath.replace(/\./g, '_')
  ])
  return items.some((e) => aliases.has(String(e.field || '').trim()))
}

export function validateStructure(analysis) {
  const errors = []
  walkSchema(schema, analysis, 'analysis', errors)
  // Stronger required string checks
  if (isObj(analysis)) {
    for (const section of ['relevance', 'context', 'journey', 'settlement', 'discovery', 'review']) {
      if (!isObj(analysis[section])) continue
      for (const [k, v] of Object.entries(analysis[section])) {
        if (typeof v !== 'string' || !v.trim()) errors.push(`analysis.${section}.${k}: empty`)
      }
    }
  }
  return errors
}

export function validateEvidenceSpans(analysis, sourceText) {
  const errors = []
  const items = Array.isArray(analysis?.evidence) ? analysis.evidence : []
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (!checkString(item?.field) || !checkString(item?.text)) {
      errors.push(`evidence[${i}]: field/text required`)
      continue
    }
    if (!isExactSpan(sourceText, item.text)) {
      errors.push(`evidence[${i}]: invented_or_inexact_span`)
    }
  }
  for (const [fieldPath, getter] of EVIDENCE_REQUIRED_WHEN_ASSERTED) {
    const value = getter(analysis)
    if (!needsEvidence(value)) continue
    if (fieldPath.endsWith('within_seven_days') && value === 'unknown') continue
    if (fieldPath.endsWith('primary_theme') && String(value).toLowerCase() === 'other') continue
    // Scope evidence required only when making a definite seven-day claim.
    if (
      fieldPath.endsWith('scope') &&
      analysis?.settlement?.within_seven_days === 'unknown'
    ) {
      continue
    }
    if (!evidenceCovers(analysis, fieldPath)) {
      if (
        fieldPath.startsWith('settlement.') &&
        analysis?.relevance?.classification === 'irrelevant'
      ) {
        continue
      }
      // Free-tier models often omit dedicated rows for classification/theme/scope
      // while still returning exact settlement spans. Accept supporting spans.
      if (
        (fieldPath === 'relevance.classification' || fieldPath === 'discovery.primary_theme') &&
        Array.isArray(analysis?.evidence) &&
        analysis.evidence.some((e) => checkString(e?.text) && isExactSpan(sourceText, e.text))
      ) {
        continue
      }
      if (
        (fieldPath === 'settlement.scope' || fieldPath === 'settlement.within_seven_days') &&
        evidenceCovers(analysis, 'settlement.payment_state')
      ) {
        continue
      }
      errors.push(`missing_evidence_for:${fieldPath}`)
    }
  }
  return errors
}

export function validateBusinessRules(analysis) {
  const errors = []
  const s = analysis?.settlement
  if (!s) return ['settlement: missing']

  if (s.within_seven_days === 'yes') {
    if (s.scope === 'share') {
      errors.push('within_seven_days_yes_requires_group_scope_or_explicit_full_closure')
    }
    if (!['paid', 'paid_external'].includes(s.payment_state)) {
      errors.push('within_seven_days_yes_requires_paid_or_paid_external')
    }
    if (s.payment_state === 'paid_external' && s.recording_state !== 'recorded') {
      errors.push('external_payment_yes_metric_requires_recorded_confirmation')
    }
    if (s.partial_settlement === 'yes') {
      errors.push('within_seven_days_yes_cannot_be_partial')
    }
    if (s.payment_state === 'partially_paid' || s.payment_state === 'unpaid') {
      errors.push('within_seven_days_yes_contradicts_payment_state')
    }
  }

  if (s.within_seven_days === 'no') {
    if (s.payment_state === 'paid' && s.scope === 'group') {
      const hours = parseHours(s.settlement_duration_hours)
      if (hours != null && hours <= 168) {
        errors.push('within_seven_days_no_contradicts_duration_le_168')
      }
    }
  }

  const hours = parseHours(s.settlement_duration_hours)
  if (hours != null && s.scope === 'group' && ['paid', 'paid_external'].includes(s.payment_state)) {
    if (s.payment_state === 'paid_external' && s.recording_state !== 'recorded') {
      // duration alone cannot force yes
    } else {
      const implied = sevenDayFromHours(hours)
      if (s.within_seven_days !== 'unknown' && s.within_seven_days !== implied) {
        // Only enforce when model claims a definite yes/no with numeric hours
        if (implied === 'yes' && s.within_seven_days === 'no' && hours <= 168) {
          errors.push('duration_implies_yes_but_marked_no')
        }
        if (implied === 'no' && s.within_seven_days === 'yes' && hours > 168) {
          errors.push('duration_implies_no_but_marked_yes')
        }
      }
      // Exact boundary helpers used by tests via validateSevenDayBoundary
    }
  }

  if (s.intentional_deferment === 'yes' && s.within_seven_days === 'yes') {
    // Planned deferment can still settle fast; only flag if duration unknown and they claimed yes without payment evidence
    if (!['paid', 'paid_external'].includes(s.payment_state)) {
      errors.push('intentional_deferment_without_observed_payment_cannot_be_yes')
    }
  }

  if (s.partial_settlement === 'yes' && s.within_seven_days === 'yes') {
    errors.push('partial_cannot_be_full_seven_day_yes')
  }

  if (s.disputed === 'yes' && s.within_seven_days === 'yes') {
    errors.push('disputed_cannot_be_seven_day_yes')
  }

  // Enum sanity for nested known lists already in schema walk; double-check critical ones
  if (!checkEnum(s.within_seven_days, enums.within_seven_days)) {
    errors.push('invalid_within_seven_days')
  }

  return errors
}

export function validateSevenDayBoundary(hours) {
  return sevenDayFromHours(hours)
}

/**
 * Full validation. Returns { ok, errors, quarantined }.
 * Invented evidence or rule breaks quarantine the output from reporting.
 */
export function validateAnalysis(analysis, sourceText) {
  const errors = [
    ...validateStructure(analysis),
    ...validateEvidenceSpans(analysis, sourceText),
    ...validateBusinessRules(analysis)
  ]
  const unique = [...new Set(errors)]
  return {
    ok: unique.length === 0,
    errors: unique,
    quarantined: unique.length > 0
  }
}

/** Map a valid V2 analysis to the legacy V1 flat shape for compatibility exports. */
export function toV1(analysis) {
  const payment = analysis?.settlement?.payment_state
  const settlementMap = {
    paid: 'paid',
    partially_paid: 'partially_paid',
    unpaid: 'unpaid',
    paid_external: 'paid_outside_unrecorded',
    deferred: 'deferred',
    disputed: 'unknown',
    unknown: 'unknown'
  }
  const evidence = Array.isArray(analysis?.evidence) && analysis.evidence[0]?.text
    ? analysis.evidence[0].text
    : 'unknown'
  return {
    relevance: analysis?.relevance?.classification || 'uncertain',
    sentiment: analysis?.discovery?.sentiment || 'unknown',
    settlement: settlementMap[payment] || 'unknown',
    within_seven_days: analysis?.settlement?.within_seven_days || 'unknown',
    theme: analysis?.discovery?.primary_theme || 'Other',
    observation: analysis?.journey?.actual_behaviour || analysis?.relevance?.explanation || 'unknown',
    evidence
  }
}
