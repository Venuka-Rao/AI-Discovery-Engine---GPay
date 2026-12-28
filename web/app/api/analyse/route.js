import { safe } from '../../../lib/analyse.mjs'
import { analyseV2, handleAnalyseRequest, liveEnabled } from '../../../lib/v2/provider.mjs'
import {
  allowPublicRequest,
  PUBLIC_QUOTA_NOTES,
  redisConfigured,
  redisRecordTokens
} from '../../../lib/publicQuota.mjs'

export const maxDuration = 30

const fail = (error, status, extra = {}) => Response.json({ error, ...extra }, { status })

export async function POST(req) {
  const env = process.env

  // Public anonymous access: no login / passcode. Historical UI stays available even if AI is off.
  if (!liveEnabled(env)) {
    return fail(
      'Live AI analysis is temporarily unavailable. Historical research views remain open.',
      503,
      {
        quota_exhausted: true,
        live_enabled: false,
        quota_backend: redisConfigured(env) ? 'upstash' : 'memory_or_unset'
      }
    )
  }

  // Enforce actual request size, not only declared length.
  const raw = Buffer.from(await req.arrayBuffer())
  if (raw.byteLength > 8000) return fail('Too large.', 413)

  let body
  try {
    body = JSON.parse(raw.toString('utf8'))
  } catch {
    return fail('Invalid JSON body.', 400)
  }

  const text = body?.text
  if (!safe(text)) {
    return fail('Please use 8–1,200 characters without contact details or links.', 400)
  }

  // Public single-record analysis only — reject bulk-style payloads.
  if (Array.isArray(body?.texts) || Array.isArray(body?.records) || body?.bulk === true) {
    return fail('Bulk analysis is not available on the public route.', 400)
  }

  const gate = await allowPublicRequest(req, env)
  if (!gate.ok) {
    return fail(gate.error, gate.status, {
      code: gate.code,
      quota_exhausted: Boolean(gate.quota_exhausted),
      quota_backend: gate.backend || (redisConfigured(env) ? 'upstash' : 'memory')
    })
  }

  // Production guidance: persistent shared limits need Redis (see PUBLIC_QUOTA_NOTES).
  if (process.env.VERCEL && !redisConfigured(env)) {
    // Soft warning header for operators; request still proceeds with per-instance memory.
    // Mentors/PMs should configure Upstash before heavy public demos.
  }

  const version = body?.version === 'v1' ? 'v1' : 'v2'
  const result =
    version === 'v1'
      ? await handleAnalyseRequest({ text, version: 'v1', env })
      : await analyseV2(text, { env, synthetic: Boolean(body?.synthetic) })

  if (!result.ok) {
    return fail(result.error, result.status, {
      contractVersion: result.contractVersion,
      validationErrors: result.validationErrors,
      providerStatus: result.providerStatus,
      providerCategory: result.providerCategory,
      quarantined: result.quarantined,
      quota_exhausted: result.quota_exhausted
    })
  }

  try {
    await redisRecordTokens(env, result.tokens || 0)
  } catch {
    // Token accounting failure must not leak analysis; request already succeeded.
  }

  if (version === 'v1') {
    return Response.json({
      analysis: result.analysis,
      model: result.model,
      promptVersion: result.promptVersion || '1.0',
      contractVersion: 'v1',
      timestamp: result.timestamp,
      tokens: result.tokens
    })
  }

  return Response.json({
    analysis: result.analysis,
    analysis_v1: result.analysis_v1,
    linkedFields: result.linkedFields,
    model: result.model,
    promptVersion: result.promptVersion,
    schemaVersion: result.schemaVersion,
    contractVersion: 'v2',
    language_hint: result.language_hint,
    timestamp: result.timestamp,
    tokens: result.tokens,
    synthetic: result.synthetic || false,
    quota_backend: redisConfigured(env) ? 'upstash' : 'memory',
    // Operator note only when memory backend is active in production-like envs
    ...(redisConfigured(env)
      ? {}
      : { quota_note: PUBLIC_QUOTA_NOTES.without_redis })
  })
}
