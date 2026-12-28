/**
 * One-shot free-tier probe. Prints status/headers/error type only. Never prints the API key.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function loadEnvLocal() {
  const path = resolve('web/.env.local')
  const text = readFileSync(path, 'utf8')
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#') || !line.includes('=')) continue
    const i = line.indexOf('=')
    const k = line.slice(0, i).trim()
    const v = line.slice(i + 1).trim()
    if (k && !(k in process.env)) process.env[k] = v
  }
}

loadEnvLocal()
const key = process.env.GROQ_API_KEY
if (!key) {
  console.log(JSON.stringify({ ok: false, error: 'missing_GROQ_API_KEY' }))
  process.exit(1)
}

const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
    messages: [{ role: 'user', content: 'Reply with exactly: {"ok":true}' }],
    max_completion_tokens: 20,
    temperature: 0
  })
})

const headers = {}
for (const name of [
  'retry-after',
  'x-ratelimit-limit-requests',
  'x-ratelimit-remaining-requests',
  'x-ratelimit-limit-tokens',
  'x-ratelimit-remaining-tokens',
  'x-ratelimit-reset-requests',
  'x-ratelimit-reset-tokens'
]) {
  const v = res.headers.get(name)
  if (v) headers[name] = v
}

const bodyText = await res.text()
let parsed
try {
  parsed = JSON.parse(bodyText)
} catch {
  parsed = null
}

const out = {
  ok: res.ok,
  status: res.status,
  headers,
  error_type: parsed?.error?.type || null,
  error_code: parsed?.error?.code || null,
  error_message: parsed?.error?.message
    ? String(parsed.error.message).replace(/gsk_[A-Za-z0-9]+/g, 'gsk_[REDACTED]').slice(0, 300)
    : null,
  usage_total: parsed?.usage?.total_tokens ?? null,
  model: parsed?.model || null
}
console.log(JSON.stringify(out, null, 2))
process.exit(res.ok ? 0 : 2)
