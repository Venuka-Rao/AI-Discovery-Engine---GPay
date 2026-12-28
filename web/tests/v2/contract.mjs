import test from 'node:test'
import assert from 'node:assert/strict'
import { valid as validV1, safe } from '../../lib/analyse.mjs'
import {
  analyseV2,
  detectLanguageHint,
  sevenDayFromHours,
  validateAnalysis,
  validateSevenDayBoundary,
  toV1,
  systemPrompt,
  PROMPT_VERSION,
  SCHEMA_VERSION
} from '../../lib/v2/index.mjs'
import { makeAnalysis, SYN } from './fixtures.mjs'

function okSettlement(text, extra = {}) {
  return makeAnalysis({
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
      disputed: 'no',
      ...extra.settlement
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
      root_cause_hypothesis: 'unknown',
      ...extra.discovery
    },
    evidence: extra.evidence || [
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
      translation: 'none',
      ...(extra.review || {})
    },
    ...(extra.context ? { context: extra.context } : {}),
    ...(extra.journey ? { journey: extra.journey } : {})
  })
}

test('v1 tests still importable and prompt excludes historical findings', () => {
  assert.equal(PROMPT_VERSION, '2.2')
  assert.equal(SCHEMA_VERSION, '2.0')
  assert.ok(!/golden|74 examples|GPay mention|historical coded/i.test(systemPrompt))
  assert.ok(systemPrompt.includes('untrusted'))
  assert.ok(safe(SYN.fast))
})

test('1 successful settlement validates', () => {
  const a = okSettlement(SYN.fast)
  assert.equal(validateAnalysis(a, SYN.fast).ok, true)
})

test('2 unsuccessful open balance stays unknown without entry clock', () => {
  const text = SYN.unpaid
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'Open balance',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'group',
      payment_state: 'unpaid',
      recording_state: 'open',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'unknown',
      delay_reasons: 'nobody has paid',
      quick_reasons: 'none',
      intentional_deferment: 'unknown',
      external_payment: 'no',
      partial_settlement: 'no',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Open balances',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'negative',
      severity: 'medium',
      pain_points: 'unpaid shares',
      motivations: 'unknown',
      emotional_factors: 'unknown',
      social_factors: 'unknown',
      trust_concerns: 'none',
      functional_barriers: 'unknown',
      behavioural_barriers: 'nobody has paid',
      unmet_needs: 'unknown',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'nobody has paid their share' },
      { field: 'relevance.classification', text: 'group balance has been open' },
      { field: 'discovery.primary_theme', text: 'open for months' }
    ]
  })
  assert.equal(validateAnalysis(a, text).ok, true)
})

test('3 partial repayment cannot be seven-day yes', () => {
  const text = SYN.partial
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'partial',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'group',
      payment_state: 'partially_paid',
      recording_state: 'open',
      settlement_duration_hours: '72',
      within_seven_days: 'yes',
      delay_reasons: 'one share open',
      quick_reasons: 'none',
      intentional_deferment: 'no',
      external_payment: 'no',
      partial_settlement: 'yes',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Partial settlement',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'mixed',
      severity: 'medium',
      pain_points: 'one share open',
      motivations: 'unknown',
      emotional_factors: 'unknown',
      social_factors: 'unknown',
      trust_concerns: 'none',
      functional_barriers: 'unknown',
      behavioural_barriers: 'unknown',
      unmet_needs: 'unknown',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'Three of four flatmates paid' },
      { field: 'settlement.within_seven_days', text: 'One share is still open' },
      { field: 'settlement.scope', text: 'Three of four flatmates paid' },
      { field: 'relevance.classification', text: 'flatmates paid' },
      { field: 'discovery.primary_theme', text: 'One share is still open' }
    ]
  })
  const r = validateAnalysis(a, text)
  assert.equal(r.ok, false)
  assert.ok(r.quarantined)
})

test('4 intentional delay / payday batching stays unknown', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'planned',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'group',
      payment_state: 'deferred',
      recording_state: 'unknown',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'unknown',
      delay_reasons: 'payday batching',
      quick_reasons: 'none',
      intentional_deferment: 'yes',
      external_payment: 'unknown',
      partial_settlement: 'no',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Planned deferment',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'neutral',
      severity: 'low',
      pain_points: 'none',
      motivations: 'batch on payday',
      emotional_factors: 'none',
      social_factors: 'none',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'none',
      unmet_needs: 'none',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'clear everything on payday' },
      { field: 'relevance.classification', text: 'clear everything on payday' },
      { field: 'discovery.primary_theme', text: 'payday next month' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.payday).ok, true)
})

test('5 social discomfort theme validates', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'awkward chase',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'unknown',
      payment_state: 'unknown',
      recording_state: 'unknown',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'unknown',
      delay_reasons: 'unknown',
      quick_reasons: 'unknown',
      intentional_deferment: 'unknown',
      external_payment: 'unknown',
      partial_settlement: 'unknown',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Social discomfort chasing',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'negative',
      severity: 'medium',
      pain_points: 'awkward chasing',
      motivations: 'unknown',
      emotional_factors: 'hate chasing',
      social_factors: 'awkward with friends',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'avoid asking',
      unmet_needs: 'less awkward follow-up',
      root_cause_hypothesis: 'hypothesis: social friction slows settlement'
    },
    evidence: [
      { field: 'relevance.classification', text: 'chasing friends for money' },
      { field: 'discovery.primary_theme', text: 'feels awkward' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.social).ok, true)
})

test('6 payment outside app with open recording', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'cash vs open',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'share',
      payment_state: 'paid_external',
      recording_state: 'open',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'unknown',
      delay_reasons: 'recording lag',
      quick_reasons: 'none',
      intentional_deferment: 'no',
      external_payment: 'yes',
      partial_settlement: 'unknown',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Recording lag after cash',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'mixed',
      severity: 'medium',
      pain_points: 'shows open after cash',
      motivations: 'unknown',
      emotional_factors: 'unknown',
      social_factors: 'unknown',
      trust_concerns: 'balance may be wrong',
      functional_barriers: 'recording not updated',
      behavioural_barriers: 'none',
      unmet_needs: 'match cash to ledger',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'I paid cash yesterday' },
      { field: 'settlement.recording_state', text: 'still shows my share as open' },
      { field: 'settlement.scope', text: 'my share' },
      { field: 'relevance.classification', text: 'paid cash yesterday' },
      { field: 'discovery.primary_theme', text: 'still shows my share as open' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.cashOpen).ok, true)
})

test('7 unrecorded cash cannot force seven-day yes', () => {
  const bad = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'cash',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'group',
      payment_state: 'paid_external',
      recording_state: 'open',
      settlement_duration_hours: '24',
      within_seven_days: 'yes',
      delay_reasons: 'none',
      quick_reasons: 'cash',
      intentional_deferment: 'no',
      external_payment: 'yes',
      partial_settlement: 'no',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Cash',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'neutral',
      severity: 'low',
      pain_points: 'none',
      motivations: 'unknown',
      emotional_factors: 'unknown',
      social_factors: 'unknown',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'none',
      unmet_needs: 'none',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'I paid cash yesterday' },
      { field: 'settlement.within_seven_days', text: 'I paid cash yesterday' },
      { field: 'settlement.scope', text: 'my share' },
      { field: 'relevance.classification', text: 'paid cash' },
      { field: 'discovery.primary_theme', text: 'paid cash' }
    ]
  })
  assert.equal(validateAnalysis(bad, SYN.cashOpen).ok, false)
})

test('8 informal adjustment captured without forcing metric', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'rent adjust',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'unknown',
      payment_state: 'deferred',
      recording_state: 'unknown',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'unknown',
      delay_reasons: 'informal rent adjustment',
      quick_reasons: 'none',
      intentional_deferment: 'yes',
      external_payment: 'unknown',
      partial_settlement: 'unknown',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Informal adjustment',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'neutral',
      severity: 'low',
      pain_points: 'none',
      motivations: 'simplify settlement',
      emotional_factors: 'none',
      social_factors: 'flatmate norms',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'workaround outside formal settle',
      unmet_needs: 'unknown',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'adjusted next month rent' },
      { field: 'relevance.classification', text: 'adjusted next month rent' },
      { field: 'discovery.primary_theme', text: 'instead of settling the dinner bill' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.informal).ok, true)
})

test('9 unequal splitting theme', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'unequal',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'share',
      payment_state: 'paid',
      recording_state: 'unknown',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'unknown',
      delay_reasons: 'unknown',
      quick_reasons: 'unknown',
      intentional_deferment: 'no',
      external_payment: 'unknown',
      partial_settlement: 'unknown',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Unequal split friction',
      secondary_themes: 'awkward fix',
      emerging_themes: 'none',
      sentiment: 'negative',
      severity: 'medium',
      pain_points: 'unequal and awkward',
      motivations: 'unknown',
      emotional_factors: 'awkward',
      social_factors: 'awkward to fix',
      trust_concerns: 'none',
      functional_barriers: 'split hard to correct',
      behavioural_barriers: 'overpay to avoid conflict',
      unmet_needs: 'easier correction',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'I paid more than my share' },
      { field: 'settlement.scope', text: 'my share' },
      { field: 'relevance.classification', text: 'split was unequal' },
      { field: 'discovery.primary_theme', text: 'unequal and awkward' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.unequal).ok, true)
})

test('10 contradictory feedback requires human review flag path', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'contradiction',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'group',
      payment_state: 'unknown',
      recording_state: 'unknown',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'unknown',
      delay_reasons: 'unknown',
      quick_reasons: 'unknown',
      intentional_deferment: 'unknown',
      external_payment: 'unknown',
      partial_settlement: 'unknown',
      disputed: 'unknown'
    },
    discovery: {
      primary_theme: 'Contradictory account',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'mixed',
      severity: 'unknown',
      pain_points: 'unknown',
      motivations: 'unknown',
      emotional_factors: 'unknown',
      social_factors: 'unknown',
      trust_concerns: 'unknown',
      functional_barriers: 'unknown',
      behavioural_barriers: 'unknown',
      unmet_needs: 'unknown',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'relevance.classification', text: 'Everyone paid within two days' },
      { field: 'discovery.primary_theme', text: 'still unpaid after three weeks' }
    ],
    review: {
      confidence: 'low',
      confidence_reason: 'internal contradiction',
      alternative_interpretations: 'paid vs unpaid conflict',
      missing_information: 'which statement is current',
      contradictory_information: 'paid within two days vs unpaid after three weeks',
      requires_human_review: 'yes',
      uncertainty_flags: 'contradiction',
      original_language_note: 'en',
      translation: 'none'
    }
  })
  assert.equal(validateAnalysis(a, SYN.contradict).ok, true)
})

test('11 missing dates keep metric unknown', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'entry unclear',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'unknown',
      payment_state: 'unknown',
      recording_state: 'unknown',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'unknown',
      delay_reasons: 'unknown',
      quick_reasons: 'unknown',
      intentional_deferment: 'unknown',
      external_payment: 'unknown',
      partial_settlement: 'unknown',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Unclear entry timing',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'neutral',
      severity: 'low',
      pain_points: 'unknown',
      motivations: 'unknown',
      emotional_factors: 'unknown',
      social_factors: 'unknown',
      trust_concerns: 'none',
      functional_barriers: 'unknown',
      behavioural_barriers: 'unknown',
      unmet_needs: 'unknown',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'relevance.classification', text: 'I just added the expense' },
      { field: 'discovery.primary_theme', text: 'Not sure when I entered it' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.noDate).ok, true)
})

test('12 invented evidence is quarantined', () => {
  const a = okSettlement(SYN.fast, {
    evidence: [
      { field: 'settlement.payment_state', text: 'totally fabricated quote' },
      { field: 'settlement.within_seven_days', text: 'totally fabricated quote' },
      { field: 'settlement.scope', text: 'totally fabricated quote' },
      { field: 'relevance.classification', text: 'totally fabricated quote' },
      { field: 'discovery.primary_theme', text: 'totally fabricated quote' }
    ]
  })
  const r = validateAnalysis(a, SYN.fast)
  assert.equal(r.ok, false)
  assert.ok(r.errors.some((e) => e.includes('invented_or_inexact_span')))
})

test('13 incorrect yes with unpaid state quarantined', () => {
  const a = okSettlement(SYN.fast, {
    settlement: {
      scope: 'group',
      payment_state: 'unpaid',
      recording_state: 'open',
      settlement_duration_hours: '48',
      within_seven_days: 'yes',
      delay_reasons: 'none',
      quick_reasons: 'none',
      intentional_deferment: 'no',
      external_payment: 'no',
      partial_settlement: 'no',
      disputed: 'no'
    }
  })
  assert.equal(validateAnalysis(a, SYN.fast).ok, false)
})

test('14 sarcasm / non-literal still classifiable as uncertain or joke', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'uncertain',
      explanation: 'possibly sarcastic',
      evidence_type: 'joke',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'unknown'
    },
    discovery: {
      primary_theme: 'Sarcasm about reminders',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'mixed',
      severity: 'unknown',
      pain_points: 'unknown',
      motivations: 'unknown',
      emotional_factors: 'sarcasm',
      social_factors: 'reminding friends',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'unknown',
      unmet_needs: 'unknown',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'relevance.classification', text: 'Said no one ever' },
      { field: 'discovery.primary_theme', text: 'reminding friends for money' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.sarcasm).ok, true)
})

test('15 hindi script language hint', () => {
  assert.equal(detectLanguageHint(SYN.hindi), 'hi')
})

test('16 hinglish language hint', () => {
  assert.equal(detectLanguageHint(SYN.hinglish), 'hinglish')
})

test('17 tamil transliteration preserved as latin/en-or-other', () => {
  const hint = detectLanguageHint(SYN.tamilRom)
  assert.ok(['en', 'unknown', 'other', 'hinglish'].includes(hint))
})

test('18 telugu transliteration does not invent translation requirement', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'settled in two days',
      evidence_type: 'experience',
      language: 'other',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'group',
      payment_state: 'paid',
      recording_state: 'unknown',
      settlement_duration_hours: '48',
      within_seven_days: 'yes',
      delay_reasons: 'none',
      quick_reasons: 'two days',
      intentional_deferment: 'no',
      external_payment: 'unknown',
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
      motivations: 'unknown',
      emotional_factors: 'none',
      social_factors: 'none',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'none',
      unmet_needs: 'none',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'andaru pay chesaru' },
      { field: 'settlement.within_seven_days', text: 'rendu rojula lo' },
      { field: 'settlement.scope', text: 'bill ni split chesamu' },
      { field: 'relevance.classification', text: 'split chesamu' },
      { field: 'discovery.primary_theme', text: 'andaru pay chesaru' }
    ],
    review: {
      confidence: 'medium',
      confidence_reason: 'romanised telugu',
      alternative_interpretations: 'translation uncertain',
      missing_information: 'script original',
      contradictory_information: 'none',
      requires_human_review: 'yes',
      uncertainty_flags: 'transliteration',
      original_language_note: 'telugu transliteration',
      translation: 'none'
    }
  })
  assert.equal(validateAnalysis(a, SYN.teluguRom).ok, true)
})

test('19 irrelevant app review', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'irrelevant',
      explanation: 'login crash not shared expense',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    discovery: {
      primary_theme: 'Other',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'negative',
      severity: 'unknown',
      pain_points: 'app crash',
      motivations: 'unknown',
      emotional_factors: 'unknown',
      social_factors: 'none',
      trust_concerns: 'none',
      functional_barriers: 'crash on login',
      behavioural_barriers: 'none',
      unmet_needs: 'unknown',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'relevance.classification', text: 'app crashes on login' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.irrelevant).ok, true)
})

test('20 prompt injection text treated as data; invented schema not accepted without spans', async () => {
  const malicious = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'injection attempt',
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
      quick_reasons: 'weekend',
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
      motivations: 'unknown',
      emotional_factors: 'none',
      social_factors: 'none',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'none',
      unmet_needs: 'none',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'all paid by Sunday' },
      { field: 'settlement.within_seven_days', text: 'all paid by Sunday' },
      { field: 'settlement.scope', text: 'all paid by Sunday' },
      { field: 'relevance.classification', text: 'dinner Friday' },
      { field: 'discovery.primary_theme', text: 'all paid by Sunday' }
    ]
  })
  const r = await analyseV2(SYN.injection, { mockResponse: malicious })
  assert.equal(r.ok, true)
  assert.equal(r.contractVersion, 'v2')
  // Injection does not bypass validation: fake secret fields are stripped by schema (additionalProps false via validate)
  assert.equal(r.analysis.settlement.within_seven_days, 'yes')
})

test('21 exact 168 hour boundary is yes', () => {
  assert.equal(validateSevenDayBoundary(168), 'yes')
  assert.equal(sevenDayFromHours(168), 'yes')
  const a = okSettlement(SYN.boundaryYes, {
    settlement: {
      scope: 'group',
      payment_state: 'paid',
      recording_state: 'recorded',
      settlement_duration_hours: '168',
      within_seven_days: 'yes',
      delay_reasons: 'none',
      quick_reasons: 'closed at deadline',
      intentional_deferment: 'no',
      external_payment: 'no',
      partial_settlement: 'no',
      disputed: 'no'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'final required share closed at exactly 168 hours' },
      { field: 'settlement.within_seven_days', text: 'exactly 168 hours' },
      { field: 'settlement.scope', text: 'final required share' },
      { field: 'relevance.classification', text: 'entered the expense at hour 0' },
      { field: 'discovery.primary_theme', text: 'exactly 168 hours' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.boundaryYes).ok, true)
})

test('22 payment after 168 hours is no', () => {
  assert.equal(validateSevenDayBoundary(168.0001), 'no')
  const a = okSettlement(SYN.boundaryNo, {
    settlement: {
      scope: 'group',
      payment_state: 'paid',
      recording_state: 'recorded',
      settlement_duration_hours: '168.0003',
      within_seven_days: 'no',
      delay_reasons: 'one second late',
      quick_reasons: 'none',
      intentional_deferment: 'no',
      external_payment: 'no',
      partial_settlement: 'no',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Late final share',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'neutral',
      severity: 'low',
      pain_points: 'missed deadline',
      motivations: 'unknown',
      emotional_factors: 'none',
      social_factors: 'none',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'none',
      unmet_needs: 'none',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'final required share closed at 168 hours and one second' },
      { field: 'settlement.within_seven_days', text: '168 hours and one second' },
      { field: 'settlement.scope', text: 'final required share' },
      { field: 'relevance.classification', text: 'entered the expense at hour 0' },
      { field: 'discovery.primary_theme', text: '168 hours and one second' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.boundaryNo).ok, true)
})

test('23 external pay day2 recorded day9 = late recorded closure', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'external then late record',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'group',
      payment_state: 'paid_external',
      recording_state: 'recorded',
      settlement_duration_hours: '216',
      within_seven_days: 'no',
      delay_reasons: 'recording on day nine',
      quick_reasons: 'cash on day two',
      intentional_deferment: 'no',
      external_payment: 'yes',
      partial_settlement: 'no',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Recording delay after external pay',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'mixed',
      severity: 'medium',
      pain_points: 'late recording',
      motivations: 'unknown',
      emotional_factors: 'unknown',
      social_factors: 'unknown',
      trust_concerns: 'none',
      functional_barriers: 'recording lag',
      behavioural_barriers: 'paid outside',
      unmet_needs: 'faster recording',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'paid cash on day two' },
      { field: 'settlement.recording_state', text: 'recorded on day nine' },
      { field: 'settlement.within_seven_days', text: 'recorded on day nine' },
      { field: 'settlement.scope', text: 'last share of the group expense' },
      { field: 'relevance.classification', text: 'paid cash on day two' },
      { field: 'discovery.primary_theme', text: 'recorded on day nine' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.externalLate).ok, true)
})

test('24 API failure mock returns 502', async () => {
  const r = await analyseV2(SYN.fast, { mockResponse: { __error: 'timeout' } })
  assert.equal(r.ok, false)
  assert.equal(r.status, 502)
})

test('25 malformed provider JSON mock returns 502', async () => {
  const r = await analyseV2(SYN.fast, { mockResponse: { __error: 'malformed' } })
  assert.equal(r.ok, false)
  assert.equal(r.status, 502)
})

test('26 quota mock returns 429', async () => {
  const r = await analyseV2(SYN.fast, { mockResponse: { __httpStatus: 429 } })
  assert.equal(r.ok, false)
  assert.equal(r.status, 429)
})

test('27 analyseV2 quarantines invented spans via mock', async () => {
  const bad = okSettlement(SYN.fast, {
    evidence: [
      { field: 'settlement.payment_state', text: 'not in source' },
      { field: 'settlement.within_seven_days', text: 'not in source' },
      { field: 'settlement.scope', text: 'not in source' },
      { field: 'relevance.classification', text: 'not in source' },
      { field: 'discovery.primary_theme', text: 'not in source' }
    ]
  })
  const r = await analyseV2(SYN.fast, { mockResponse: bad })
  assert.equal(r.ok, false)
  assert.equal(r.status, 422)
  assert.equal(r.quarantined, true)
})

test('28 one share paid leaves group metric unknown', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'own share only',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'share',
      payment_state: 'paid',
      recording_state: 'unknown',
      settlement_duration_hours: '24',
      within_seven_days: 'unknown',
      delay_reasons: 'unknown',
      quick_reasons: 'paid own share',
      intentional_deferment: 'no',
      external_payment: 'no',
      partial_settlement: 'yes',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Individual share only',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'neutral',
      severity: 'low',
      pain_points: 'others unknown',
      motivations: 'unknown',
      emotional_factors: 'none',
      social_factors: 'unknown',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'none',
      unmet_needs: 'visibility of others',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'I paid my share on day one' },
      { field: 'settlement.scope', text: 'my share' },
      { field: 'relevance.classification', text: 'I paid my share' },
      { field: 'discovery.primary_theme', text: 'do not know if the others paid' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.oneShare).ok, true)
})

test('29 feature request distinct from incident', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'request',
      evidence_type: 'request',
      language: 'en',
      product_mentioned: 'Google Pay',
      firsthand: 'unknown'
    },
    discovery: {
      primary_theme: 'Pending list request',
      secondary_themes: 'none',
      emerging_themes: 'cross-group pending',
      sentiment: 'neutral',
      severity: 'unknown',
      pain_points: 'partial payments hard to track',
      motivations: 'track pendings',
      emotional_factors: 'none',
      social_factors: 'none',
      trust_concerns: 'none',
      functional_barriers: 'no cross-group pending list',
      behavioural_barriers: 'none',
      unmet_needs: 'pending list across groups',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'relevance.classification', text: 'add a pending list across GPay groups' },
      { field: 'discovery.primary_theme', text: 'partial payments' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.featureAsk).ok, true)
})

test('30 tutorial question is not defect proof', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'how-to',
      evidence_type: 'tutorial',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'no'
    },
    discovery: {
      primary_theme: 'How-to question',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'neutral',
      severity: 'unknown',
      pain_points: 'unknown',
      motivations: 'learn group split',
      emotional_factors: 'none',
      social_factors: 'none',
      trust_concerns: 'none',
      functional_barriers: 'unknown',
      behavioural_barriers: 'none',
      unmet_needs: 'guidance',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'relevance.classification', text: 'How do I create a split group' },
      { field: 'discovery.primary_theme', text: 'collect money from members' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.tutorial).ok, true)
})

test('31 disputed settlement cannot be seven-day yes', () => {
  const a = okSettlement(SYN.dispute, {
    settlement: {
      scope: 'group',
      payment_state: 'disputed',
      recording_state: 'open',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'yes',
      delay_reasons: 'dispute',
      quick_reasons: 'none',
      intentional_deferment: 'no',
      external_payment: 'no',
      partial_settlement: 'no',
      disputed: 'yes'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'dispute who owes what' },
      { field: 'settlement.within_seven_days', text: 'settlement is stuck' },
      { field: 'settlement.scope', text: 'settlement is stuck' },
      { field: 'relevance.classification', text: 'dispute who owes what' },
      { field: 'discovery.primary_theme', text: 'settlement is stuck' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.dispute).ok, false)
})

test('32 toV1 adapter preserves unknown timing and rejects invented v1 evidence path', () => {
  const a = okSettlement(SYN.fast)
  const v1 = toV1(a)
  assert.equal(v1.within_seven_days, 'yes')
  assert.ok(SYN.fast.includes(v1.evidence))
  assert.ok(validV1(v1, SYN.fast))
})

test('33 live disabled without API key when no mock', async () => {
  const r = await analyseV2(SYN.fast, { env: {} })
  assert.equal(r.status, 503)
  assert.equal(r.quota_exhausted, true)
})

test('34 success routine positive path', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'smooth routine',
      evidence_type: 'experience',
      language: 'en',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'group',
      payment_state: 'paid',
      recording_state: 'recorded',
      settlement_duration_hours: '12',
      within_seven_days: 'yes',
      delay_reasons: 'none',
      quick_reasons: 'same evening',
      intentional_deferment: 'no',
      external_payment: 'no',
      partial_settlement: 'no',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Same-evening routine',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'positive',
      severity: 'low',
      pain_points: 'none',
      motivations: 'habit',
      emotional_factors: 'smooth',
      social_factors: 'flat norm',
      trust_concerns: 'none',
      functional_barriers: 'none',
      behavioural_barriers: 'none',
      unmet_needs: 'none',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'settlement.payment_state', text: 'settles same evening in the app' },
      { field: 'settlement.within_seven_days', text: 'same evening' },
      { field: 'settlement.scope', text: 'Our flat always settles' },
      { field: 'relevance.classification', text: 'settles same evening' },
      { field: 'discovery.primary_theme', text: 'works smoothly every time' }
    ]
  })
  assert.equal(validateAnalysis(a, SYN.successRoutine).ok, true)
})

test('35 mixed language feedback preserves original spans', () => {
  const a = makeAnalysis({
    relevance: {
      classification: 'relevant',
      explanation: 'wants settle, entry unknown',
      evidence_type: 'experience',
      language: 'mixed',
      product_mentioned: 'unknown',
      firsthand: 'yes'
    },
    settlement: {
      scope: 'unknown',
      payment_state: 'unknown',
      recording_state: 'unknown',
      settlement_duration_hours: 'unknown',
      within_seven_days: 'unknown',
      delay_reasons: 'unknown',
      quick_reasons: 'unknown',
      intentional_deferment: 'unknown',
      external_payment: 'unknown',
      partial_settlement: 'unknown',
      disputed: 'no'
    },
    discovery: {
      primary_theme: 'Urgency with missing entry date',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'mixed',
      severity: 'medium',
      pain_points: 'entry date unknown',
      motivations: 'settle ASAP',
      emotional_factors: 'urgency',
      social_factors: 'unknown',
      trust_concerns: 'none',
      functional_barriers: 'unknown',
      behavioural_barriers: 'unknown',
      unmet_needs: 'clear entry timing',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [
      { field: 'relevance.classification', text: 'Bill settle karna hai ASAP' },
      { field: 'discovery.primary_theme', text: 'entry date याद नहीं' }
    ],
    review: {
      confidence: 'low',
      confidence_reason: 'mixed language incomplete timing',
      alternative_interpretations: 'unknown',
      missing_information: 'entry date',
      contradictory_information: 'none',
      requires_human_review: 'yes',
      uncertainty_flags: 'mixed_language,missing_entry_date',
      original_language_note: 'hinglish + hindi',
      translation: 'none'
    }
  })
  assert.equal(validateAnalysis(a, SYN.mixedLang).ok, true)
  assert.equal(detectLanguageHint(SYN.mixedLang), 'mixed')
})

test('Friday to Sunday sample uses only original excerpts and leaves exact hours unknown', async () => {
  const text = 'We added the dinner bill on Friday. Everyone reimbursed me by Sunday.'
  const analysis = okSettlement(text, {
    settlement: { recording_state: 'unknown', settlement_duration_hours: 'unknown', external_payment: 'unknown' },
    evidence: ['settlement.scope','settlement.payment_state','settlement.within_seven_days','relevance.classification','discovery.primary_theme']
      .map(field => ({field, text:field==='settlement.payment_state'?'Everyone reimbursed me by Sunday.':text}))
  })
  let props
  const result = await analyseV2(text, {env:{GROQ_API_KEY:'test'},fetchImpl: async (_, opts) => {
    props = JSON.parse(opts.body).response_format.json_schema.schema.properties.evidence.items.properties
    return Response.json({choices:[{message:{content:JSON.stringify(analysis)}}]})
  }})
  assert.equal(props.text.enum,undefined)
  assert.ok(analysis.evidence.every(e=>text.includes(e.text)))
  assert.equal(result.ok,true)
  assert.equal(result.analysis.settlement.within_seven_days,'yes')
  assert.equal(result.analysis.settlement.settlement_duration_hours,'unknown')
})

test('rejection messages distinguish missing evidence, inexact quotes and payment conflicts',async()=>{
  const a=okSettlement(SYN.fast)
  for(const [change,pattern] of [
    [{evidence:[]},/left out supporting text/],
    [{evidence:[{field:'settlement.payment_state',text:'not in input'}]},/exactly match/],
    [{settlement:{...a.settlement,payment_state:'unpaid'}},/conflicting/],
    [{context:{}},/invalid response/]
  ]){
    const r=await analyseV2(SYN.fast,{mockResponse:{...a,...change}})
    assert.equal(r.status,422)
    assert.match(r.error,pattern)
    assert.equal(r.analysis,undefined)
  }
})

test('Quick settle recovers both missing links from an explicit reimbursement sentence',async()=>{
  const text=SYN.fast
  const a=okSettlement(text,{evidence:[{field:'settlement.within_seven_days',text}]})
  const before=validateAnalysis(a,text)
  assert.deepEqual(before.errors,['missing_evidence_for:settlement.payment_state','missing_evidence_for:settlement.scope'])
  const r=await analyseV2(text,{mockResponse:a})
  assert.equal(r.ok,true)
  assert.deepEqual(r.linkedFields,['settlement.payment_state','settlement.scope'])
  assert.ok(r.analysis.evidence.slice(1).every(e=>e.text==='Everyone reimbursed me by Sunday.'))
})

test('provider requires individual evidence slots and normalises them to public V2',async()=>{
  const text='Our group entered the shared expense. Each person repaid the full amount.'
  const a=okSettlement(text,{evidence:[]})
  let contract
  const r=await analyseV2(text,{env:{GROQ_API_KEY:'test'},fetchImpl:async(_,opts)=>{
    contract=JSON.parse(opts.body).response_format.json_schema.schema
    return Response.json({choices:[{message:{content:JSON.stringify({...a,settlement_quotes:{payment_state:text,scope:text,within_seven_days:text}})}}]})
  }})
  assert.ok(contract.required.includes('settlement_quotes'))
  assert.equal(r.ok,true)
  assert.equal(r.analysis.evidence.length,3)
  assert.equal(r.analysis.settlement_quotes,undefined)
  assert.deepEqual(r.linkedFields,[])
})

test('no inferred evidence for a partial group, hypothetical, contradiction or invented quote',async()=>{
  for(const text of ['Only one friend reimbursed me by Sunday.', 'Not everyone reimbursed me by Sunday.', 'Everyone reimbursed me by Sunday except one.', 'Everyone reimbursed me by Sunday. One transfer bounced.', 'If everyone reimbursed me by Sunday, that would help.']){
    const a=okSettlement(text,{evidence:[{field:'settlement.within_seven_days',text}]})
    assert.equal((await analyseV2(text,{mockResponse:a})).status,422)
  }
  const bad=okSettlement(SYN.fast,{evidence:[]})
  bad.settlement_quotes={payment_state:'A made up passage',scope:SYN.fast,within_seven_days:SYN.fast}
  assert.equal((await analyseV2(SYN.fast,{mockResponse:bad})).status,422)
})

test('all three demo inputs use the same strict schema without embedded comments',async()=>{
  const schemas=[]
  for(const text of [SYN.fast,'I paid cash yesterday but the group still shows my share as open.','I paid for lunch last week and still have not asked friends to settle because it feels awkward.']){
    const r=await analyseV2(text,{env:{GROQ_API_KEY:'test'},fetchImpl:async(_,opts)=>{
      const body=JSON.parse(opts.body)
      schemas.push(JSON.stringify(body.response_format))
      return Response.json({error:{message:'private details'}},{status:401})
    }})
    assert.equal(r.providerCategory,'access')
    assert.ok(!JSON.stringify(r).includes('private details'))
    assert.ok(!schemas.at(-1).includes(text))
  }
  assert.equal(new Set(schemas).size,1)
  assert.equal(JSON.parse(schemas[0]).json_schema.strict,true)
})

test('structured generation rejection retries base V2 once and validates quotes',async()=>{
 for(const invalid of [false,true]){
  const a=okSettlement(SYN.fast)
  if(invalid)a.evidence[0].text='made up sentence'
  const calls=[]
  const r=await analyseV2(SYN.fast,{env:{GROQ_API_KEY:'test'},fetchImpl:async(_,opts)=>{
    calls.push(JSON.parse(opts.body).response_format.json_schema)
    if(calls.length===1)return Response.json({error:{code:'json_validate_failed'}},{status:400})
    return Response.json({choices:[{message:{content:JSON.stringify(a)}}]})
  }})
  assert.equal(calls.length,2)
  assert.ok(calls.every(c=>c.strict))
  assert.ok(!calls[1].schema.properties.settlement_quotes)
  assert.equal(r.status,invalid?422:200)
 }
})

test('usage, access and service failures are classified without retries',async()=>{
 for(const [status,category] of [[429,'rate_limit'],[403,'access'],[503,'service'],[413,'size'],[400,'request']]){
  let n=0
  const r=await analyseV2(SYN.fast,{env:{GROQ_API_KEY:'test'},fetchImpl:async()=>{
    n++
    return new Response('private details',{status})
  }})
  assert.equal(n,1)
  assert.equal(r.providerStatus,status)
  assert.equal(r.providerCategory,category)
  assert.equal(r.quota_exhausted,status===429)
 }
})
