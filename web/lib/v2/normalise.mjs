/** Text and language helpers for V2. Never mutates research meaning. */

const DEVANAGARI = /[\u0900-\u097F]/
const TAMIL = /[\u0B80-\u0BFF]/
const TELUGU = /[\u0C00-\u0C7F]/
const LATIN = /[A-Za-z]/

/** Preserve original; return a non-destructive trimmed copy for analysis input. */
export function prepareInput(text) {
  if (typeof text !== 'string') return ''
  return text.normalize('NFC').replace(/\u0000/g, '').trim()
}

export function byteLength(text) {
  return Buffer.byteLength(String(text ?? ''), 'utf8')
}

export function detectLanguageHint(text) {
  const t = String(text || '')
  const hasDev = DEVANAGARI.test(t)
  const hasTa = TAMIL.test(t)
  const hasTe = TELUGU.test(t)
  const hasLat = LATIN.test(t)
  const scripts = [hasDev, hasTa, hasTe, hasLat].filter(Boolean).length
  if (scripts > 1) return 'mixed'
  if (hasTa) return 'ta'
  if (hasTe) return 'te'
  if (hasDev && hasLat) return 'mixed'
  if (hasDev) return 'hi'
  // Rough Hinglish: Latin script with common Hindi romanisations / particles
  if (
    hasLat &&
    /\b(hai|nahi|yaar|bhai|paisa|kiya|kar|diya|sab|nahin|kya|mat|rehne|pannom)\b/i.test(t)
  ) {
    return 'hinglish'
  }
  if (hasLat) return 'en'
  return 'unknown'
}

/** Exact substring check — invented quotes fail. */
export function isExactSpan(source, span) {
  if (typeof source !== 'string' || typeof span !== 'string') return false
  const s = span.trim()
  if (!s || s.length > 240) return false
  return source.includes(s)
}

export function parseHours(value) {
  if (value == null) return null
  const raw = String(value).trim().toLowerCase()
  if (!raw || raw === 'unknown' || raw === 'none' || raw === 'n/a') return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return null
  return n
}

/**
 * Seven-day business rule on explicit duration only.
 * 168 hours inclusive = yes boundary; >168 = no.
 */
export function sevenDayFromHours(hours) {
  if (hours == null) return 'unknown'
  if (hours <= 168) return 'yes'
  return 'no'
}

/** Build provider-safe payload: feedback text only + optional de-identified context. */
export function buildProviderPayload(text, context = {}) {
  const allowed = {}
  if (context.language_hint) allowed.language_hint = String(context.language_hint)
  if (context.source_channel) allowed.source_channel = String(context.source_channel)
  return {
    feedback: prepareInput(text),
    ...allowed
  }
}

/**
 * Free-tier models sometimes emit "" instead of "unknown".
 * Coerce blank strings recursively so schema/validation stays stable.
 * Does not invent factual claims.
 */
export function coerceEmptyStringsToUnknown(value) {
  if (Array.isArray(value)) {
    return value.map((item) => coerceEmptyStringsToUnknown(item))
  }
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) {
      out[k] = coerceEmptyStringsToUnknown(v)
    }
    return out
  }
  if (typeof value === 'string' && value.trim() === '') return 'unknown'
  return value
}
