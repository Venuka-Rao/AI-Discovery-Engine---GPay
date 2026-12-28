#!/usr/bin/env node
/**
 * Local Node worker for Phase 4 batch jobs.
 * Reads one JSON request from stdin; writes one JSON response to stdout.
 * Never logs secrets or full private corpora. Mock mode by default.
 */
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { analyseV2 } from '../web/lib/v2/provider.mjs'
import { blankAnalysis, DEFAULT_MODEL, PROMPT_VERSION, SCHEMA_VERSION } from '../web/lib/v2/schema.mjs'
import { validateAnalysis } from '../web/lib/v2/validate.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function clipSpan(text, needle, fallbackLen = 24) {
  if (typeof text !== 'string') return ''
  if (needle && text.includes(needle)) return needle
  const t = text.trim()
  return t.slice(0, Math.min(fallbackLen, t.length))
}

/** Deterministic mock V2 analysis with exact evidence spans from the input. */
export function buildMockAnalysis(text, scenario = 'ok') {
  if (scenario === 'malformed') {
    return '{not-json'
  }
  if (scenario === 'invented_quote') {
    const a = blankAnalysis()
    a.relevance.classification = 'relevant'
    a.relevance.explanation = 'mock'
    a.relevance.evidence_type = 'experience'
    a.relevance.language = 'en'
    a.relevance.firsthand = 'yes'
    a.settlement.scope = 'group'
    a.settlement.payment_state = 'paid'
    a.settlement.recording_state = 'recorded'
    a.settlement.settlement_duration_hours = '48'
    a.settlement.within_seven_days = 'yes'
    a.settlement.delay_reasons = 'none'
    a.settlement.quick_reasons = 'mock'
    a.settlement.intentional_deferment = 'no'
    a.settlement.external_payment = 'no'
    a.settlement.partial_settlement = 'no'
    a.settlement.disputed = 'no'
    a.discovery.primary_theme = 'Mock theme'
    a.discovery.secondary_themes = 'none'
    a.discovery.emerging_themes = 'none'
    a.discovery.sentiment = 'neutral'
    a.discovery.severity = 'low'
    a.discovery.pain_points = 'none'
    a.discovery.motivations = 'unknown'
    a.discovery.emotional_factors = 'none'
    a.discovery.social_factors = 'none'
    a.discovery.trust_concerns = 'none'
    a.discovery.functional_barriers = 'none'
    a.discovery.behavioural_barriers = 'none'
    a.discovery.unmet_needs = 'none'
    a.discovery.root_cause_hypothesis = 'unknown'
    a.evidence = [
      { field: 'settlement.payment_state', text: 'THIS_QUOTE_IS_NOT_IN_THE_SOURCE' },
      { field: 'settlement.within_seven_days', text: 'THIS_QUOTE_IS_NOT_IN_THE_SOURCE' },
      { field: 'settlement.scope', text: 'THIS_QUOTE_IS_NOT_IN_THE_SOURCE' },
      { field: 'relevance.classification', text: 'THIS_QUOTE_IS_NOT_IN_THE_SOURCE' },
      { field: 'discovery.primary_theme', text: 'THIS_QUOTE_IS_NOT_IN_THE_SOURCE' }
    ]
    a.review.confidence = 'low'
    a.review.confidence_reason = 'mock invented'
    a.review.alternative_interpretations = 'none'
    a.review.missing_information = 'none'
    a.review.contradictory_information = 'none'
    a.review.requires_human_review = 'yes'
    a.review.uncertainty_flags = 'invented'
    a.review.original_language_note = 'en'
    a.review.translation = 'none'
    return a
  }

  const span = clipSpan(text, null, 40)
  const a = blankAnalysis()
  a.relevance.classification = 'relevant'
  a.relevance.explanation = 'Synthetic mock analysis for offline batch testing'
  a.relevance.evidence_type = 'experience'
  a.relevance.language = 'en'
  a.relevance.product_mentioned = 'unknown'
  a.relevance.firsthand = 'yes'
  a.context.role = 'unknown'
  a.context.group_type = 'unknown'
  a.journey.actual_behaviour = span || 'unknown'
  a.journey.payment_method = 'unknown'
  a.settlement.scope = 'unknown'
  a.settlement.payment_state = 'unknown'
  a.settlement.recording_state = 'unknown'
  a.settlement.settlement_duration_hours = 'unknown'
  a.settlement.within_seven_days = 'unknown'
  a.settlement.delay_reasons = 'unknown'
  a.settlement.quick_reasons = 'unknown'
  a.settlement.intentional_deferment = 'unknown'
  a.settlement.external_payment = 'unknown'
  a.settlement.partial_settlement = 'unknown'
  a.settlement.disputed = 'unknown'
  a.discovery.primary_theme = 'Mock offline theme'
  a.discovery.secondary_themes = 'none'
  a.discovery.emerging_themes = 'none'
  a.discovery.sentiment = 'neutral'
  a.discovery.severity = 'unknown'
  a.discovery.pain_points = 'unknown'
  a.discovery.motivations = 'unknown'
  a.discovery.emotional_factors = 'unknown'
  a.discovery.social_factors = 'unknown'
  a.discovery.trust_concerns = 'none'
  a.discovery.functional_barriers = 'unknown'
  a.discovery.behavioural_barriers = 'unknown'
  a.discovery.unmet_needs = 'unknown'
  a.discovery.root_cause_hypothesis = 'unknown'
  a.evidence = [
    { field: 'relevance.classification', text: span },
    { field: 'discovery.primary_theme', text: span }
  ]
  a.review.confidence = 'low'
  a.review.confidence_reason = 'offline mock worker'
  a.review.alternative_interpretations = 'unknown'
  a.review.missing_information = 'full live model judgement'
  a.review.contradictory_information = 'none'
  a.review.requires_human_review = 'yes'
  a.review.uncertainty_flags = 'mock_only'
  a.review.original_language_note = 'en'
  a.review.translation = 'none'

  if (scenario === 'quota') {
    return { __httpStatus: 429 }
  }
  if (scenario === 'timeout') {
    return { __error: 'timeout' }
  }
  return a
}

export async function handleWorkerRequest(req) {
  const text = req?.text
  const mode = req?.mode === 'live' ? 'live' : 'mock'
  const scenario = req?.scenario || 'ok'
  const model = req?.model || DEFAULT_MODEL
  const promptVersion = req?.prompt_version || PROMPT_VERSION
  const schemaVersion = req?.schema_version || SCHEMA_VERSION

  if (!text || typeof text !== 'string') {
    return { ok: false, error_code: 'missing_text', error: 'text required' }
  }

  // Hard privacy filters: refuse if obvious PII markers remain for live mode.
  if (mode === 'live' && /@|upi|https?:/i.test(text)) {
    return { ok: false, error_code: 'privacy_hold', error: 'Refusing live send: possible identifier patterns' }
  }

  if (mode === 'mock') {
    if (scenario === 'malformed') {
      return { ok: false, error_code: 'malformed_json', error: 'Malformed model output' }
    }
    const mock = buildMockAnalysis(text, scenario)
    if (mock?.__httpStatus === 429) {
      return { ok: false, error_code: 'quota_429', error: 'Model quota reached. Try later.', retry_after: 2 }
    }
    if (mock?.__error === 'timeout') {
      return { ok: false, error_code: 'timeout', error: 'Timeout or unreadable model output.' }
    }
    const checked = validateAnalysis(mock, text)
    if (!checked.ok) {
      return {
        ok: false,
        error_code: 'validation_failed',
        error: 'Output failed schema or quote checks.',
        validationErrors: checked.errors,
        quarantined: true
      }
    }
    return {
      ok: true,
      analysis: mock,
      model,
      prompt_version: promptVersion,
      schema_version: schemaVersion,
      tokens_input: Math.max(20, Math.ceil(text.length / 4)),
      tokens_output: 400,
      result_kind: 'mock',
      is_mock: true,
      is_synthetic: true,
      reportable: false
    }
  }

  // Live path — only when explicitly requested by orchestrator with env present.
  const result = await analyseV2(text, {
    env: process.env,
    includeV1: false
  })
  if (!result.ok) {
    return {
      ok: false,
      error_code: `http_${result.status}`,
      error: result.error,
      validationErrors: result.validationErrors,
      quarantined: result.quarantined
    }
  }
  return {
    ok: true,
    analysis: result.analysis,
    model: result.model,
    prompt_version: result.promptVersion || promptVersion,
    schema_version: result.schemaVersion || schemaVersion,
    tokens_input: result.tokens || 0,
    tokens_output: 0,
    result_kind: 'live',
    is_mock: false,
    is_synthetic: Boolean(req?.is_synthetic),
    reportable: !req?.is_synthetic
  }
}

async function readStdinJson() {
  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
  const lines = []
  for await (const line of rl) lines.push(line)
  const raw = lines.join('\n').trim()
  if (!raw) throw new Error('empty_stdin')
  return JSON.parse(raw)
}

async function main() {
  try {
    const req = await readStdinJson()
    const res = await handleWorkerRequest(req)
    process.stdout.write(JSON.stringify(res))
  } catch (err) {
    process.stdout.write(
      JSON.stringify({ ok: false, error_code: 'worker_crash', error: String(err?.message || err) })
    )
    process.exitCode = 1
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
