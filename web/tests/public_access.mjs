/**
 * Public anonymous access + quota guards (mocked only — no live Groq calls).
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  allowPublicRequest,
  __resetMemoryQuotaForTests,
  quotaConfig,
  redisConfigured,
  PUBLIC_QUOTA_NOTES,
  visitorKey
} from '../lib/publicQuota.mjs'
import { analyseV2, liveEnabled, handleAnalyseRequest } from '../lib/v2/provider.mjs'
import { safe } from '../lib/analyse.mjs'
import { makeAnalysis, SYN } from './v2/fixtures.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function mockReq(headers = {}) {
  const h = new Headers({
    'x-forwarded-for': '203.0.113.10',
    'user-agent': 'public-access-test',
    ...headers
  })
  return { headers: h }
}

function okMock() {
  return {
    ...makeAnalysis({
      relevance: {
        classification: 'relevant',
        explanation: 'Describes shared expense settlement',
        evidence_type: 'experience',
        language: 'en',
        product_mentioned: 'unknown',
        firsthand: 'yes'
      },
      settlement: {
        scope: 'group',
        payment_state: 'paid',
        recording_state: 'recorded',
        settlement_duration_hours: '48',
        within_seven_days: 'yes',
        delay_reasons: 'none',
        quick_reasons: 'same weekend reimbursement',
        intentional_deferment: 'no',
        external_payment: 'no',
        partial_settlement: 'no',
        disputed: 'no'
      },
      discovery: {
        primary_theme: 'Quick settlement',
        secondary_themes: 'none',
        emerging_themes: 'none',
        sentiment: 'positive',
        severity: 'low',
        pain_points: 'none',
        motivations: 'close balances quickly',
        emotional_factors: 'none',
        social_factors: 'none',
        trust_concerns: 'none',
        functional_barriers: 'none',
        behavioural_barriers: 'none',
        unmet_needs: 'none',
        root_cause_hypothesis: 'unknown'
      },
      evidence: [
        { field: 'settlement.payment_state', text: 'Everyone reimbursed me by Sunday' },
        { field: 'settlement.within_seven_days', text: 'Everyone reimbursed me by Sunday' },
        { field: 'settlement.scope', text: 'Everyone reimbursed me by Sunday' },
        { field: 'relevance.classification', text: 'dinner bill' },
        { field: 'discovery.primary_theme', text: 'Everyone reimbursed me by Sunday' }
      ],
      review: {
        confidence: 'medium',
        confidence_reason: 'explicit short timeline',
        alternative_interpretations: 'entry day assumed from wording',
        missing_information: 'exact entry timestamp',
        contradictory_information: 'none',
        requires_human_review: 'no',
        uncertainty_flags: 'none',
        original_language_note: 'en',
        translation: 'none'
      }
    }),
    __usage: 120
  }
}

test('anonymous analysis succeeds with mock and no passcode', async () => {
  const r = await analyseV2(SYN.fast, { mockResponse: okMock(), env: {} })
  assert.equal(r.ok, true)
  assert.equal(r.contractVersion, 'v2')
  assert.ok(r.analysis)
})

test('liveEnabled requires only GROQ_API_KEY', () => {
  assert.equal(liveEnabled({}), false)
  assert.equal(liveEnabled({ GROQ_API_KEY: 'gsk_test' }), true)
  assert.equal(liveEnabled({ DEMO_PASSCODE: 'x' }), false)
})

test('env.example requires GROQ_API_KEY and omits DEMO_PASSCODE', () => {
  const text = readFileSync(join(root, '.env.example'), 'utf8')
  assert.match(text, /GROQ_API_KEY=/)
  assert.doesNotMatch(text, /DEMO_PASSCODE/)
})

test('page source has no demo passcode field', () => {
  const page = readFileSync(join(root, 'app/page.js'), 'utf8')
  const live = readFileSync(join(root, 'components/views/LiveAnalyseView.js'), 'utf8')
  assert.doesNotMatch(page, /Demo passcode/i)
  assert.doesNotMatch(live, /Demo passcode/i)
  assert.doesNotMatch(page, /body:JSON\.stringify\(\{text,code/)
  assert.doesNotMatch(live, /body:JSON\.stringify\(\{text,code/)
  assert.match(live, /No login or passcode/)
})

test('API route has no passcode validation', () => {
  const route = readFileSync(join(root, 'app/api/analyse/route.js'), 'utf8')
  assert.doesNotMatch(route, /DEMO_PASSCODE/)
  assert.doesNotMatch(route, /body\?\.code/)
  assert.match(route, /allowPublicRequest/)
  assert.match(route, /Bulk analysis is not available/)
})

test('provider never references DEMO_PASSCODE', () => {
  const provider = readFileSync(join(root, 'lib/v2/provider.mjs'), 'utf8')
  assert.doesNotMatch(provider, /DEMO_PASSCODE/)
})

test('client analyse path keeps API key server-side only', () => {
  const provider = readFileSync(join(root, 'lib/v2/provider.mjs'), 'utf8')
  assert.match(provider, /env\.GROQ_API_KEY/)
  assert.doesNotMatch(provider, /NEXT_PUBLIC_GROQ/)
  assert.ok(safe(SYN.fast))
})

test('private research archive paths are outside web deploy root', () => {
  assert.equal(existsSync(join(root, 'private')), false)
  for (const file of ['golden_set.csv','relevant_feedback.csv','results.jsonl','raw_feedback.csv']) {
    for (const folder of ['', 'app', 'public']) assert.equal(existsSync(join(root,folder,file)),false)
  }
})

test('rate limit per minute blocks after configured threshold', async () => {
  __resetMemoryQuotaForTests()
  const env = {
    PUBLIC_MAX_REQUESTS_PER_MINUTE: '2',
    PUBLIC_MAX_REQUESTS_PER_DAY_PER_VISITOR: '100',
    PUBLIC_MAX_REQUESTS_PER_DAY_GLOBAL: '1000',
    PUBLIC_MAX_TOKENS_PER_DAY_GLOBAL: '999999'
  }
  const req = mockReq()
  assert.equal((await allowPublicRequest(req, env)).ok, true)
  assert.equal((await allowPublicRequest(req, env)).ok, true)
  const blocked = await allowPublicRequest(req, env)
  assert.equal(blocked.ok, false)
  assert.equal(blocked.status, 429)
  assert.equal(blocked.code, 'rate_limit_minute')
})

test('visitor day quota exhaustion returns friendly message', async () => {
  __resetMemoryQuotaForTests()
  const env = {
    PUBLIC_MAX_REQUESTS_PER_MINUTE: '100',
    PUBLIC_MAX_REQUESTS_PER_DAY_PER_VISITOR: '1',
    PUBLIC_MAX_REQUESTS_PER_DAY_GLOBAL: '1000',
    PUBLIC_MAX_TOKENS_PER_DAY_GLOBAL: '999999'
  }
  const req = mockReq()
  assert.equal((await allowPublicRequest(req, env)).ok, true)
  const blocked = await allowPublicRequest(req, env)
  assert.equal(blocked.ok, false)
  assert.equal(blocked.status, 429)
  assert.match(blocked.error, /Historical research views remain available/)
})

test('global day quota exhaustion returns quota_exhausted', async () => {
  __resetMemoryQuotaForTests()
  const env = {
    PUBLIC_MAX_REQUESTS_PER_MINUTE: '100',
    PUBLIC_MAX_REQUESTS_PER_DAY_PER_VISITOR: '100',
    PUBLIC_MAX_REQUESTS_PER_DAY_GLOBAL: '1',
    PUBLIC_MAX_TOKENS_PER_DAY_GLOBAL: '999999'
  }
  const req = mockReq()
  assert.equal((await allowPublicRequest(req, env)).ok, true)
  const blocked = await allowPublicRequest(req, env)
  assert.equal(blocked.ok, false)
  assert.equal(blocked.status, 503)
  assert.equal(blocked.quota_exhausted, true)
  assert.match(blocked.error, /Live AI analysis is temporarily unavailable/)
})

test('provider 429 mock surfaces exhaustion without network', async () => {
  const r = await analyseV2(SYN.fast, {
    mockResponse: { __httpStatus: 429 },
    env: { GROQ_API_KEY: 'x' }
  })
  assert.equal(r.ok, false)
  assert.equal(r.status, 429)
  assert.equal(r.quota_exhausted, true)
  assert.match(r.error, /Historical dashboards remain open/)
})

test('handleAnalyseRequest works anonymously with mock', async () => {
  const r = await handleAnalyseRequest({
    text: SYN.fast,
    version: 'v2',
    env: {},
    mockResponse: okMock()
  })
  assert.equal(r.ok, true)
})

test('redisConfigured false without Upstash secrets', () => {
  assert.equal(redisConfigured({}), false)
  assert.equal(
    redisConfigured({ UPSTASH_REDIS_REST_URL: 'https://x', UPSTASH_REDIS_REST_TOKEN: 't' }),
    true
  )
  assert.match(PUBLIC_QUOTA_NOTES.without_redis, /not sufficient for public production/)
})

test('visitor fingerprint is not an auth secret', () => {
  const k = visitorKey(mockReq({ 'x-forwarded-for': '198.51.100.1' }))
  assert.match(k, /^v:/)
  assert.ok(!k.includes('passcode'))
})

test('quota defaults are finite and positive', () => {
  const c = quotaConfig({})
  assert.ok(c.perMinute > 0)
  assert.ok(c.perVisitorDay > 0)
  assert.ok(c.globalDay > 0)
  assert.ok(c.globalTokensDay > 0)
})
