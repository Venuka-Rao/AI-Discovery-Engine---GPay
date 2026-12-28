/** V2 structured analysis contract for shared-expense discovery. */

export const PROMPT_VERSION = '2.1'
export const SCHEMA_VERSION = '2.0'
export const DEFAULT_MODEL = 'openai/gpt-oss-20b'

export const enums = {
  relevance: ['relevant', 'irrelevant', 'uncertain'],
  evidence_type: ['experience', 'advice', 'request', 'tutorial', 'joke', 'documentation', 'unknown'],
  firsthand: ['yes', 'no', 'unknown'],
  role: ['payer', 'participant', 'organiser', 'observer', 'unknown'],
  group_type: ['trip', 'flatmates', 'colleagues', 'couple', 'family', 'friends', 'mixed', 'unknown'],
  payment_method: ['in_app', 'upi_external', 'cash', 'bank_transfer', 'mixed', 'none_stated', 'unknown'],
  scope: ['share', 'group', 'unknown'],
  payment_state: ['paid', 'partially_paid', 'unpaid', 'paid_external', 'deferred', 'disputed', 'unknown'],
  recording_state: ['recorded', 'open', 'not_applicable', 'unknown'],
  yn_unknown: ['yes', 'no', 'unknown'],
  within_seven_days: ['yes', 'no', 'unknown'],
  sentiment: ['positive', 'negative', 'neutral', 'mixed', 'unknown'],
  severity: ['low', 'medium', 'high', 'unknown'],
  confidence: ['high', 'medium', 'low', 'unknown'],
  language: ['en', 'hi', 'hinglish', 'ta', 'te', 'mixed', 'other', 'unknown']
}

const S = (enumKey) => ({ type: 'string', enum: enums[enumKey] })
const T = () => ({ type: 'string' })

/** Closed JSON Schema for Groq structured outputs (strict). */
export const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['relevance', 'context', 'journey', 'settlement', 'discovery', 'evidence', 'review'],
  properties: {
    relevance: {
      type: 'object',
      additionalProperties: false,
      required: [
        'classification',
        'explanation',
        'evidence_type',
        'language',
        'product_mentioned',
        'firsthand'
      ],
      properties: {
        classification: S('relevance'),
        explanation: T(),
        evidence_type: S('evidence_type'),
        language: S('language'),
        product_mentioned: T(),
        firsthand: S('firsthand')
      }
    },
    context: {
      type: 'object',
      additionalProperties: false,
      required: [
        'role',
        'group_type',
        'group_size',
        'relationship_context',
        'expense_category',
        'expense_amount',
        'currency'
      ],
      properties: {
        role: S('role'),
        group_type: S('group_type'),
        group_size: T(),
        relationship_context: T(),
        expense_category: T(),
        expense_amount: T(),
        currency: T()
      }
    },
    journey: {
      type: 'object',
      additionalProperties: false,
      required: [
        'creation_motivation',
        'expected_outcome',
        'actual_behaviour',
        'action_after_creation',
        'settlement_initiation',
        'settlement_completion',
        'communication_behaviour',
        'payment_method',
        'workaround'
      ],
      properties: {
        creation_motivation: T(),
        expected_outcome: T(),
        actual_behaviour: T(),
        action_after_creation: T(),
        settlement_initiation: T(),
        settlement_completion: T(),
        communication_behaviour: T(),
        payment_method: S('payment_method'),
        workaround: T()
      }
    },
    settlement: {
      type: 'object',
      additionalProperties: false,
      required: [
        'scope',
        'payment_state',
        'recording_state',
        'settlement_duration_hours',
        'within_seven_days',
        'delay_reasons',
        'quick_reasons',
        'intentional_deferment',
        'external_payment',
        'partial_settlement',
        'disputed'
      ],
      properties: {
        scope: S('scope'),
        payment_state: S('payment_state'),
        recording_state: S('recording_state'),
        settlement_duration_hours: T(),
        within_seven_days: S('within_seven_days'),
        delay_reasons: T(),
        quick_reasons: T(),
        intentional_deferment: S('yn_unknown'),
        external_payment: S('yn_unknown'),
        partial_settlement: S('yn_unknown'),
        disputed: S('yn_unknown')
      }
    },
    discovery: {
      type: 'object',
      additionalProperties: false,
      required: [
        'pain_points',
        'motivations',
        'emotional_factors',
        'social_factors',
        'trust_concerns',
        'functional_barriers',
        'behavioural_barriers',
        'unmet_needs',
        'primary_theme',
        'secondary_themes',
        'emerging_themes',
        'sentiment',
        'severity',
        'root_cause_hypothesis'
      ],
      properties: {
        pain_points: T(),
        motivations: T(),
        emotional_factors: T(),
        social_factors: T(),
        trust_concerns: T(),
        functional_barriers: T(),
        behavioural_barriers: T(),
        unmet_needs: T(),
        primary_theme: T(),
        secondary_themes: T(),
        emerging_themes: T(),
        sentiment: S('sentiment'),
        severity: S('severity'),
        root_cause_hypothesis: T()
      }
    },
    evidence: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['field', 'text'],
        properties: {
          field: T(),
          text: T()
        }
      }
    },
    review: {
      type: 'object',
      additionalProperties: false,
      required: [
        'confidence',
        'confidence_reason',
        'alternative_interpretations',
        'missing_information',
        'contradictory_information',
        'requires_human_review',
        'uncertainty_flags',
        'original_language_note',
        'translation'
      ],
      properties: {
        confidence: S('confidence'),
        confidence_reason: T(),
        alternative_interpretations: T(),
        missing_information: T(),
        contradictory_information: T(),
        requires_human_review: S('yn_unknown'),
        uncertainty_flags: T(),
        original_language_note: T(),
        translation: T()
      }
    }
  }
}

/** Empty/unknown skeleton used by tests and adapters. */
export function blankAnalysis() {
  return {
    relevance: {
      classification: 'uncertain',
      explanation: 'unknown',
      evidence_type: 'unknown',
      language: 'unknown',
      product_mentioned: 'unknown',
      firsthand: 'unknown'
    },
    context: {
      role: 'unknown',
      group_type: 'unknown',
      group_size: 'unknown',
      relationship_context: 'unknown',
      expense_category: 'unknown',
      expense_amount: 'unknown',
      currency: 'unknown'
    },
    journey: {
      creation_motivation: 'unknown',
      expected_outcome: 'unknown',
      actual_behaviour: 'unknown',
      action_after_creation: 'unknown',
      settlement_initiation: 'unknown',
      settlement_completion: 'unknown',
      communication_behaviour: 'unknown',
      payment_method: 'unknown',
      workaround: 'unknown'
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
      disputed: 'unknown'
    },
    discovery: {
      pain_points: 'unknown',
      motivations: 'unknown',
      emotional_factors: 'unknown',
      social_factors: 'unknown',
      trust_concerns: 'unknown',
      functional_barriers: 'unknown',
      behavioural_barriers: 'unknown',
      unmet_needs: 'unknown',
      primary_theme: 'Other',
      secondary_themes: 'none',
      emerging_themes: 'none',
      sentiment: 'unknown',
      severity: 'unknown',
      root_cause_hypothesis: 'unknown'
    },
    evidence: [],
    review: {
      confidence: 'unknown',
      confidence_reason: 'unknown',
      alternative_interpretations: 'unknown',
      missing_information: 'unknown',
      contradictory_information: 'none',
      requires_human_review: 'yes',
      uncertainty_flags: 'insufficient_evidence',
      original_language_note: 'unknown',
      translation: 'none'
    }
  }
}
