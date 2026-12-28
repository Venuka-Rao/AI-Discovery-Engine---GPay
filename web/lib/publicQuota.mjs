/**
 * Public Live AI quota / rate limits.
 *
 * Local/dev: in-memory counters (per process).
 * Production across Vercel instances: set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
 * (Upstash free tier) so limits are shared. Without Redis, limits are best-effort per instance.
 *
 * Never stores visitor feedback text.
 */

const memory = {
  minute: new Map(), // key -> { count, reset }
  dayVisitor: new Map(),
  dayGlobal: { day: '', requests: 0, tokens: 0 }
}

function utcDay() {
  return new Date().toISOString().slice(0, 10)
}

function minuteBucket() {
  return Math.floor(Date.now() / 60000)
}

export function quotaConfig(env = process.env) {
  return {
    perMinute: Number(env.PUBLIC_MAX_REQUESTS_PER_MINUTE || 3),
    perVisitorDay: Number(env.PUBLIC_MAX_REQUESTS_PER_DAY_PER_VISITOR || 10),
    globalDay: Number(env.PUBLIC_MAX_REQUESTS_PER_DAY_GLOBAL || 80),
    globalTokensDay: Number(env.PUBLIC_MAX_TOKENS_PER_DAY_GLOBAL || 100000),
    redisUrl: env.UPSTASH_REDIS_REST_URL || '',
    redisToken: env.UPSTASH_REDIS_REST_TOKEN || ''
  }
}

export function visitorKey(req) {
  const fwd = req.headers.get('x-forwarded-for') || ''
  const ip = fwd.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  const ua = (req.headers.get('user-agent') || 'ua').slice(0, 80)
  // Lightweight fingerprint — not authentication.
  return `v:${ip}|${ua}`
}

export function redisConfigured(env = process.env) {
  const c = quotaConfig(env)
  return Boolean(c.redisUrl && c.redisToken)
}

async function redisCommand(env, command) {
  const c = quotaConfig(env)
  const res = await fetch(c.redisUrl, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + c.redisToken,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command),
    cache: 'no-store'
  })
  if (!res.ok) throw new Error('redis_unavailable')
  return res.json()
}

function memoryAllow(visitor, cfg) {
  const day = utcDay()
  const minute = minuteBucket()

  if (memory.dayGlobal.day !== day) {
    memory.dayGlobal = { day, requests: 0, tokens: 0 }
  }

  const mk = `${visitor}:${minute}`
  const minuteState = memory.minute.get(mk) || { count: 0, reset: minute }
  if (minuteState.count >= cfg.perMinute) {
    return {
      ok: false,
      status: 429,
      error: 'Too many requests right now. Please wait a minute and try again.',
      code: 'rate_limit_minute'
    }
  }

  const dk = `${visitor}:${day}`
  const dayState = memory.dayVisitor.get(dk) || { count: 0 }
  if (dayState.count >= cfg.perVisitorDay) {
    return {
      ok: false,
      status: 429,
      error:
        'You have reached today’s free visitor analysis limit. Historical research views remain available.',
      code: 'rate_limit_visitor_day'
    }
  }

  if (memory.dayGlobal.requests >= cfg.globalDay) {
    return {
      ok: false,
      status: 503,
      error:
        'Live AI analysis is temporarily unavailable because today’s free quota is exhausted. You can still explore coded evidence, filters and method notes.',
      code: 'quota_exhausted_global',
      quota_exhausted: true
    }
  }

  if (memory.dayGlobal.tokens >= cfg.globalTokensDay) {
    return {
      ok: false,
      status: 503,
      error:
        'Live AI analysis is temporarily unavailable because today’s free token budget is exhausted. Historical dashboards remain open.',
      code: 'quota_exhausted_tokens',
      quota_exhausted: true
    }
  }

  // Reserve slot
  minuteState.count += 1
  memory.minute.set(mk, minuteState)
  dayState.count += 1
  memory.dayVisitor.set(dk, dayState)
  memory.dayGlobal.requests += 1

  return { ok: true, backend: 'memory' }
}

export function memoryRecordTokens(tokens = 0) {
  const day = utcDay()
  if (memory.dayGlobal.day !== day) {
    memory.dayGlobal = { day, requests: 0, tokens: 0 }
  }
  memory.dayGlobal.tokens += Math.max(0, Number(tokens) || 0)
}

async function redisAllow(visitor, cfg, env) {
  const day = utcDay()
  const minute = minuteBucket()
  const minuteKey = `disc:min:${visitor}:${minute}`
  const visitorDayKey = `disc:vd:${visitor}:${day}`
  const globalDayKey = `disc:gd:${day}`
  const globalTokKey = `disc:gt:${day}`

  // INCR minute
  const m = await redisCommand(env, ['INCR', minuteKey])
  if (Number(m.result) === 1) await redisCommand(env, ['EXPIRE', minuteKey, 120])
  if (Number(m.result) > cfg.perMinute) {
    return {
      ok: false,
      status: 429,
      error: 'Too many requests right now. Please wait a minute and try again.',
      code: 'rate_limit_minute'
    }
  }

  const v = await redisCommand(env, ['INCR', visitorDayKey])
  if (Number(v.result) === 1) await redisCommand(env, ['EXPIRE', visitorDayKey, 90000])
  if (Number(v.result) > cfg.perVisitorDay) {
    return {
      ok: false,
      status: 429,
      error:
        'You have reached today’s free visitor analysis limit. Historical research views remain available.',
      code: 'rate_limit_visitor_day'
    }
  }

  const g = await redisCommand(env, ['INCR', globalDayKey])
  if (Number(g.result) === 1) await redisCommand(env, ['EXPIRE', globalDayKey, 90000])
  if (Number(g.result) > cfg.globalDay) {
    return {
      ok: false,
      status: 503,
      error:
        'Live AI analysis is temporarily unavailable because today’s free quota is exhausted. You can still explore coded evidence, filters and method notes.',
      code: 'quota_exhausted_global',
      quota_exhausted: true
    }
  }

  const t = await redisCommand(env, ['GET', globalTokKey])
  const tokens = Number(t.result || 0)
  if (tokens >= cfg.globalTokensDay) {
    return {
      ok: false,
      status: 503,
      error:
        'Live AI analysis is temporarily unavailable because today’s free token budget is exhausted. Historical dashboards remain open.',
      code: 'quota_exhausted_tokens',
      quota_exhausted: true
    }
  }

  return { ok: true, backend: 'upstash' }
}

export async function redisRecordTokens(env, tokens = 0) {
  if (!redisConfigured(env)) {
    memoryRecordTokens(tokens)
    return
  }
  const day = utcDay()
  const key = `disc:gt:${day}`
  const n = Math.max(0, Number(tokens) || 0)
  if (!n) return
  await redisCommand(env, ['INCRBY', key, String(n)])
  await redisCommand(env, ['EXPIRE', key, 90000])
}

/**
 * Check and consume one public analysis request slot.
 */
export async function allowPublicRequest(req, env = process.env) {
  const cfg = quotaConfig(env)
  const visitor = visitorKey(req)
  if (redisConfigured(env)) {
    try {
      return await redisAllow(visitor, cfg, env)
    } catch {
      // Fail closed for live public abuse if Redis misconfigured after being enabled.
      return {
        ok: false,
        status: 503,
        error:
          'Live AI analysis is temporarily unavailable while quota controls reconnect. Historical research views remain available.',
        code: 'quota_backend_unavailable',
        quota_exhausted: true
      }
    }
  }
  return memoryAllow(visitor, cfg)
}

/** Test helper: reset in-memory counters. */
export function __resetMemoryQuotaForTests() {
  memory.minute.clear()
  memory.dayVisitor.clear()
  memory.dayGlobal = { day: '', requests: 0, tokens: 0 }
}

export const PUBLIC_QUOTA_NOTES = {
  recommended_backend: 'Upstash Redis REST (free tier) via UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN',
  alternatives: [
    'Vercel KV / Redis integrations',
    'Cloudflare Workers KV + Worker rate limit in front of the app'
  ],
  without_redis:
    'In-memory counters only protect each serverless instance separately and are not sufficient for public production live AI.'
}
