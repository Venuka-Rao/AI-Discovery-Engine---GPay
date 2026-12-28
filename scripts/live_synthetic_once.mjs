/**
 * Single live synthetic smoke via worker. Writes summary JSON only (no secrets).
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

function loadEnvLocal() {
  const path = resolve('web/.env.local')
  const text = readFileSync(path, 'utf8')
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#') || !line.includes('=')) continue
    const i = line.indexOf('=')
    const k = line.slice(0, i).trim()
    const v = line.slice(i + 1).trim()
    if (k) process.env[k] = v
  }
}

loadEnvLocal()

const text = 'We added the dinner bill on Friday. Everyone reimbursed me by Sunday.'
const payload = JSON.stringify({
  text,
  mode: 'live',
  scenario: 'ok',
  model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  prompt_version: '2.0',
  schema_version: '2.0',
  is_synthetic: true
})

const child = spawn('node', ['researcher/worker.mjs'], {
  cwd: resolve('.'),
  env: process.env,
  stdio: ['pipe', 'pipe', 'pipe']
})

let stdout = ''
let stderr = ''
child.stdout.on('data', (d) => {
  stdout += d.toString('utf8')
})
child.stderr.on('data', (d) => {
  stderr += d.toString('utf8')
})

const done = new Promise((resolvePromise) => {
  child.on('close', (code) => resolvePromise(code))
})
child.stdin.write(payload)
child.stdin.end()
const code = await done

let result
try {
  result = JSON.parse(stdout.trim())
} catch {
  result = { ok: false, error_code: 'bad_json', error: stdout.slice(0, 300), stderr: stderr.slice(0, 300) }
}

const analysis = result.analysis || {}
const evidence = analysis.evidence || []
const summary = {
  exit_code: code,
  ok: Boolean(result.ok),
  error_code: result.error_code || null,
  error: result.error || null,
  quarantined: result.quarantined || false,
  validationErrors: result.validationErrors || [],
  result_kind: result.result_kind || null,
  is_mock: result.is_mock,
  is_synthetic: result.is_synthetic,
  model: result.model || null,
  prompt_version: result.prompt_version || null,
  schema_version: result.schema_version || null,
  tokens_input: result.tokens_input ?? null,
  tokens_output: result.tokens_output ?? null,
  relevance: analysis.relevance?.classification || null,
  payment_state: analysis.settlement?.payment_state || null,
  within_seven_days: analysis.settlement?.within_seven_days || null,
  scope: analysis.settlement?.scope || null,
  sentiment: analysis.discovery?.sentiment || null,
  primary_theme: analysis.discovery?.primary_theme || null,
  evidence_count: evidence.length,
  evidence_fields: evidence.map((e) => e.field),
  all_spans_exact_substrings: evidence.every((e) => typeof e.text === 'string' && text.includes(e.text)),
  stderr_tail: stderr ? stderr.slice(0, 200) : null
}

writeFileSync('private/live_synthetic_summary.json', JSON.stringify(summary, null, 2))
if (result.ok && result.analysis) {
  writeFileSync('private/live_synthetic_analysis.json', JSON.stringify(result, null, 2))
}
console.log(JSON.stringify(summary, null, 2))
process.exit(result.ok ? 0 : 2)
