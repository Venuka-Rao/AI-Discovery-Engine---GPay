import { DEFAULT_MODEL, PROMPT_VERSION, SCHEMA_VERSION, schema } from './schema.mjs'
import { buildMessages } from './prompt.mjs'
import {
  buildProviderPayload,
  byteLength,
  coerceEmptyStringsToUnknown,
  detectLanguageHint,
  prepareInput
} from './normalise.mjs'
import { toV1, validateAnalysis } from './validate.mjs'
import { safe } from '../analyse.mjs'

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const MAX_BODY_BYTES = 8000

export function resolveModel(env = process.env) {
  return env.GROQ_MODEL || DEFAULT_MODEL
}

/** Live path needs only the server-side Groq key. No visitor passcode. */
export function liveEnabled(env = process.env) {
  return Boolean(env.GROQ_API_KEY)
}

const QUOTA_OFF_MESSAGE =
  'Live AI analysis is temporarily unavailable. Configure the server GROQ_API_KEY to enable it. Historical research views remain available.'

/**
 * Analyse one text with V2 contract.
 * options.mockResponse: object — skips network (tests only)
 * options.fetchImpl: custom fetch
 * Never call this from automated tests without mockResponse.
 */
// Bound short-input evidence to verbatim choices. Keep the independent
// validator for all responses, including long comments and mocked runs.
function responseSchema(source) {
  if (source.length > 240) return schema
  const contract = structuredClone(schema)
  const choices = source.split(/(?<=[.!?।])\s+|[;\n]+/u).map(s => s.trim()).filter(Boolean)
  const props = contract.properties.evidence.items.properties
  props.text.enum = [...new Set([source, ...choices])].slice(0, 16)
  props.field.enum = ['relevance','context','journey','settlement','discovery','review']
    .flatMap(section => Object.keys(contract.properties[section].properties).map(key => section + '.' + key))
  return contract
}

function rejectionMessage(errors) {
  if (errors.some(e => e.includes('invented_or_inexact_span')))
    return 'A quoted passage did not exactly match your comment. The result was withheld.'
  if (errors.some(e => e.startsWith('missing_evidence_for:')))
    return 'The AI left out supporting text for a claim. The result was withheld.'
  if (errors.some(e => e.startsWith('analysis.') || e.startsWith('evidence[')))
    return 'The AI returned an incomplete or invalid response. The result was withheld.'
  return 'The AI returned conflicting payment or timing details. The result was withheld.'
}

export async function analyseV2(text, options = {}) {
  const {
    env = process.env,
    mockResponse = null,
    fetchImpl = globalThis.fetch,
    includeV1 = true,
    context = {}
  } = options

  const prepared = prepareInput(text)
  if (!safe(prepared)) {
    return {
      ok: false,
      status: 400,
      error: 'Please use 8–1,200 characters without contact details or links.'
    }
  }
  if (byteLength(JSON.stringify({ text: prepared })) > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Too large.' }
  }

  if (!mockResponse) {
    if (!liveEnabled(env)) {
      return {
        ok: false,
        status: 503,
        error: QUOTA_OFF_MESSAGE,
        quota_exhausted: true
      }
    }
  }

  const language_hint = context.language_hint || detectLanguageHint(prepared)
  const payload = buildProviderPayload(prepared, { ...context, language_hint })
  const model = resolveModel(env)
  const messages = buildMessages(payload)

  let raw
  let usage
  try {
    if (mockResponse) {
      if (mockResponse.__error === 'timeout') {
        return { ok: false, status: 502, error: 'Timeout or unreadable model output. No result saved.' }
      }
      if (mockResponse.__error === 'malformed') {
        return { ok: false, status: 502, error: 'Timeout or unreadable model output. No result saved.' }
      }
      if (mockResponse.__httpStatus) {
        const status = mockResponse.__httpStatus
        return {
          ok: false,
          status: status === 429 ? 429 : 502,
          error:
            status === 429
              ? 'Live AI analysis is temporarily unavailable because free quota was reached. Historical dashboards remain open.'
              : 'Provider refused the request. Check configuration.',
          quota_exhausted: status === 429
        }
      }
      usage = mockResponse.__usage
      // Strip test-only control keys before schema validation.
      const { __usage, __error, __httpStatus, ...clean } = mockResponse
      raw = clean
    } else {
      const res = await fetchImpl(GROQ_URL, {
        method: 'POST',
        cache: 'no-store',
        signal: AbortSignal.timeout(24500),
        headers: {
          Authorization: 'Bearer ' + env.GROQ_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model,
          messages,
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'discovery_v2', strict: true, schema: responseSchema(prepared) }
          },
          temperature: 0,
          // Free-tier TPM is tight; 4000 reduces truncated JSON vs 3500 while staying under typical 8k TPM.
          max_completion_tokens: 4000
        })
      })
      if (!res.ok) {
        return {
          ok: false,
          status: res.status === 429 ? 429 : 502,
          error:
            res.status === 429
              ? 'Live AI analysis is temporarily unavailable because free quota was reached. Historical dashboards remain open.'
              : 'Provider refused the request. Check configuration.',
          quota_exhausted: res.status === 429
        }
      }
      const out = await res.json()
      usage = out.usage?.total_tokens
      raw = JSON.parse(out.choices[0].message.content)
    }
  } catch {
    return { ok: false, status: 502, error: 'Timeout or unreadable model output. No result saved.' }
  }

  raw = coerceEmptyStringsToUnknown(raw)
  const checked = validateAnalysis(raw, prepared)
  if (!checked.ok) {
    return {
      ok: false,
      status: 422,
      error: rejectionMessage(checked.errors),
      contractVersion: 'v2',
      schemaVersion: SCHEMA_VERSION,
      promptVersion: PROMPT_VERSION,
      validationErrors: checked.errors,
      quarantined: true,
      raw_rejected: true
    }
  }

  const result = {
    ok: true,
    status: 200,
    contractVersion: 'v2',
    schemaVersion: SCHEMA_VERSION,
    promptVersion: PROMPT_VERSION,
    model,
    timestamp: new Date().toISOString(),
    tokens: usage,
    analysis: raw,
    language_hint,
    synthetic: Boolean(options.synthetic)
  }
  if (includeV1) result.analysis_v1 = toV1(raw)
  return result
}

/** Compatibility entry used by the HTTP route and tests. */
export async function handleAnalyseRequest({ text, version = 'v2', env, mockResponse, fetchImpl }) {
  if (version === 'v1') {
    const v1 = await import('../analyse.mjs')
    if (!liveEnabled(env || process.env) && !mockResponse) {
      return { ok: false, status: 503, error: QUOTA_OFF_MESSAGE, quota_exhausted: true }
    }
    const e = env || process.env
    if (!v1.safe(text)) {
      return { ok: false, status: 400, error: 'Please use 8–1,200 characters without contact details or links.' }
    }
    if (mockResponse) {
      if (!v1.valid(mockResponse, text)) {
        return { ok: false, status: 422, error: 'Output failed schema or quote checks. Review manually.' }
      }
      return {
        ok: true,
        status: 200,
        contractVersion: 'v1',
        analysis: mockResponse,
        model: resolveModel(e),
        promptVersion: '1.0',
        timestamp: new Date().toISOString()
      }
    }
    return analyseV2(text, { env: e, fetchImpl, includeV1: false }).then((r) => {
      if (!r.ok) return r
      return {
        ...r,
        contractVersion: 'v1',
        analysis: toV1(r.analysis),
        promptVersion: '1.0'
      }
    })
  }
  return analyseV2(text, { env, mockResponse, fetchImpl })
}
