/** Debug one live V2 call on synthetic text. Prints structure only. */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { schema, DEFAULT_MODEL } from '../web/lib/v2/schema.mjs'
import { buildMessages } from '../web/lib/v2/prompt.mjs'
import { buildProviderPayload, prepareInput } from '../web/lib/v2/normalise.mjs'
import { validateAnalysis } from '../web/lib/v2/validate.mjs'

function loadEnvLocal() {
  const text = readFileSync(resolve('web/.env.local'), 'utf8')
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#') || !line.includes('=')) continue
    const i = line.indexOf('=')
    const k = line.slice(0, i).trim()
    const v = line.slice(i + 1).trim()
    if (k) process.env[k] = v
  }
}

loadEnvLocal()
const key = process.env.GROQ_API_KEY
if (!key) {
  console.log(JSON.stringify({ ok: false, error: 'missing_key' }))
  process.exit(1)
}

const text = 'We added the dinner bill on Friday. Everyone reimbursed me by Sunday.'
const prepared = prepareInput(text)
const payload = buildProviderPayload(prepared, {})
const model = process.env.GROQ_MODEL || DEFAULT_MODEL
const messages = buildMessages(payload)

const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    model,
    messages,
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'discovery_v2', strict: true, schema }
    },
    max_completion_tokens: 3500,
    temperature: 0
  })
})

const headers = {}
for (const name of [
  'retry-after',
  'x-ratelimit-remaining-requests',
  'x-ratelimit-remaining-tokens',
  'x-ratelimit-reset-tokens'
]) {
  const v = res.headers.get(name)
  if (v) headers[name] = v
}

const body = await res.json()
if (!res.ok) {
  const out = {
    ok: false,
    status: res.status,
    headers,
    error: String(body?.error?.message || '')
      .replace(/gsk_[A-Za-z0-9]+/g, 'gsk_[REDACTED]')
      .slice(0, 300)
  }
  console.log(JSON.stringify(out, null, 2))
  process.exit(2)
}

let raw
try {
  raw = JSON.parse(body.choices[0].message.content)
} catch (e) {
  console.log(JSON.stringify({ ok: false, status: 502, error: 'unreadable_json', headers }, null, 2))
  process.exit(2)
}

const checked = validateAnalysis(raw, prepared)
const summary = {
  ok: checked.ok,
  status: checked.ok ? 200 : 422,
  headers,
  tokens: body.usage?.total_tokens ?? null,
  prompt_tokens: body.usage?.prompt_tokens ?? null,
  completion_tokens: body.usage?.completion_tokens ?? null,
  model: body.model || model,
  validationErrors: checked.errors || [],
  relevance: raw.relevance?.classification,
  scope: raw.settlement?.scope,
  payment_state: raw.settlement?.payment_state,
  within_seven_days: raw.settlement?.within_seven_days,
  sentiment: raw.discovery?.sentiment,
  primary_theme: raw.discovery?.primary_theme,
  evidence: (raw.evidence || []).map((e) => ({
    field: e.field,
    text_len: (e.text || '').length,
    is_span: typeof e.text === 'string' && prepared.includes(e.text)
  }))
}

writeFileSync(
  'private/debug_live_v2.json',
  JSON.stringify({ summary, raw }, null, 2)
)
console.log(JSON.stringify(summary, null, 2))
process.exit(checked.ok ? 0 : 2)
