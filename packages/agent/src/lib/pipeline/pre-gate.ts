import type { ComplianceFlag } from '@tariffos/shared-types';
import type { DecisionProvider } from '../decision/provider.js';
import {
  GROUNDING_NEED_CATEGORIES,
  LIKELY_OGA_DOMAIN_CATEGORIES,
  MERCEOLOGY_SUFFICIENCY_CATEGORIES,
  PROHIBITED_CATEGORIES,
  RGI_COMPLEXITY_CATEGORIES,
  SA_SECTION_HINT_CATEGORIES,
  type GroundingNeedChoice,
  type LikelyOgaDomainChoice,
  type MerceologySufficiencyChoice,
  type RgiComplexityChoice,
  type SaSectionHintChoice,
} from './pre-gate-categories.js';
import type { InvoiceItemInput } from './types.js';

export type {
  GroundingNeedChoice,
  LikelyOgaDomainChoice,
  MerceologySufficiencyChoice,
  RgiComplexityChoice,
  SaSectionHintChoice,
};

export interface PreGateResult {
  blocked: boolean;
  category: string;
  confidence: number;
  flag: ComplianceFlag | null;
}

export interface ItemPreTriageResult extends PreGateResult {
  groundingNeed?: GroundingNeedChoice;
  rgiComplexity?: RgiComplexityChoice;
  merceologySufficiency?: MerceologySufficiencyChoice;
  merceologyConfidence?: number;
  saSectionHint?: SaSectionHintChoice;
  saSectionConfidence?: number;
  likelyOgaDomain?: LikelyOgaDomainChoice;
  ogaConfidence?: number;
  providerName?: string;
  latencyMs: number;
}

const PRE_GATE_CONFIDENCE_THRESHOLD = 0.75;

function buildBlockedFlag(picked: string, confidence: number): ComplianceFlag {
  return {
    type: 'blocking',
    title: `Pre-Gate Compliance (${picked})`,
    text: `Item flagged before RGI classification with ${(confidence * 100).toFixed(0)}% confidence. Requires mandatory legal/OGA verification against national tariff prohibitions.`,
  };
}

/**
 * Fast System One compliance pre-gate run before RGI reasoning.
 * Flags prohibited or restricted goods early to avoid wasted LLM compute.
 */
export async function runCompliancePreGate(
  item: InvoiceItemInput,
  countryCode: string,
  provider?: DecisionProvider,
): Promise<PreGateResult> {
  if (!provider) {
    return { blocked: false, category: 'allowed', confidence: 1, flag: null };
  }

  try {
    const answer = await provider.classifyChoice({
      state: {
        product: item.description,
        origin: item.originCountry,
        jurisdiction: countryCode,
      },
      prompt:
        'Classify whether this merchandise falls under prohibited or restricted import categories before tariff classification.',
      categories: PROHIBITED_CATEGORIES,
    });

    const picked = answer.choice || 'allowed';
    const confidence = typeof answer.confidence === 'number' ? answer.confidence : 0;
    const blocked = picked !== 'allowed' && confidence >= PRE_GATE_CONFIDENCE_THRESHOLD;

    if (!blocked) {
      return { blocked: false, category: picked, confidence, flag: null };
    }

    return {
      blocked: true,
      category: picked,
      confidence,
      flag: buildBlockedFlag(picked, confidence),
    };
  } catch {
    return { blocked: false, category: 'allowed', confidence: 0, flag: null };
  }
}

/**
 * Single-call multi-choice System One triage: evaluates compliance, web-grounding need,
 * and RGI complexity in ~100ms when `classifyMultiChoice` is supported.
 */
export async function runItemPreTriage(
  item: InvoiceItemInput,
  countryCode: string,
  provider?: DecisionProvider,
): Promise<ItemPreTriageResult> {
  const startedAt = Date.now();
  if (!provider) {
    return { blocked: false, category: 'allowed', confidence: 1, flag: null, latencyMs: 0 };
  }

  if (!provider.classifyMultiChoice) {
    const preGate = await runCompliancePreGate(item, countryCode, provider);
    return {
      ...preGate,
      providerName: provider.name,
      latencyMs: Date.now() - startedAt,
    };
  }

  try {
    const answers = await provider.classifyMultiChoice({
      state: {
        product: item.description,
        origin: item.originCountry,
        jurisdiction: countryCode,
      },
      questions: {
        compliance: {
          prompt:
            'Classify whether this merchandise falls under prohibited or restricted import categories before tariff classification.',
          categories: PROHIBITED_CATEGORIES,
        },
        groundingNeed: {
          prompt: 'Does this product description require external web search to identify technical specs or brand/model details?',
          categories: GROUNDING_NEED_CATEGORIES,
        },
        rgiComplexity: {
          prompt: 'Assess expected RGI 1-6 classification complexity for routing.',
          categories: RGI_COMPLEXITY_CATEGORIES,
        },
        merceologySufficiency: {
          prompt: 'Does the description provide enough physical/functional specs to classify without asking the user?',
          categories: MERCEOLOGY_SUFFICIENCY_CATEGORIES,
        },
        saSectionHint: {
          prompt: 'Which Harmonized System macro-section best matches this good?',
          categories: SA_SECTION_HINT_CATEGORIES,
        },
        likelyOgaDomain: {
          prompt: 'Does this product fall under a regulated OGA permit domain?',
          categories: LIKELY_OGA_DOMAIN_CATEGORIES,
        },
      },
    });

    const compliance = answers.compliance;
    const picked = compliance?.choice || 'allowed';
    const confidence = typeof compliance?.confidence === 'number' ? compliance.confidence : 0;
    const blocked = picked !== 'allowed' && confidence >= PRE_GATE_CONFIDENCE_THRESHOLD;
    const groundingChoice = answers.groundingNeed?.choice as GroundingNeedChoice | undefined;
    const complexityChoice = answers.rgiComplexity?.choice as RgiComplexityChoice | undefined;
    const merceologyChoice = answers.merceologySufficiency?.choice as MerceologySufficiencyChoice | undefined;
    const saSectionChoice = answers.saSectionHint?.choice as SaSectionHintChoice | undefined;
    const ogaChoice = answers.likelyOgaDomain?.choice as LikelyOgaDomainChoice | undefined;

    return {
      blocked,
      category: picked,
      confidence,
      flag: blocked ? buildBlockedFlag(picked, confidence) : null,
      groundingNeed:
        groundingChoice && Object.hasOwn(GROUNDING_NEED_CATEGORIES, groundingChoice) ? groundingChoice : undefined,
      rgiComplexity:
        complexityChoice && Object.hasOwn(RGI_COMPLEXITY_CATEGORIES, complexityChoice) ? complexityChoice : undefined,
      merceologySufficiency:
        merceologyChoice && Object.hasOwn(MERCEOLOGY_SUFFICIENCY_CATEGORIES, merceologyChoice)
          ? merceologyChoice
          : undefined,
      merceologyConfidence: answers.merceologySufficiency?.confidence,
      saSectionHint:
        saSectionChoice && Object.hasOwn(SA_SECTION_HINT_CATEGORIES, saSectionChoice) ? saSectionChoice : undefined,
      saSectionConfidence: answers.saSectionHint?.confidence,
      likelyOgaDomain:
        ogaChoice && Object.hasOwn(LIKELY_OGA_DOMAIN_CATEGORIES, ogaChoice) ? ogaChoice : undefined,
      ogaConfidence: answers.likelyOgaDomain?.confidence,
      providerName: provider.name,
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return {
      blocked: false,
      category: 'allowed',
      confidence: 0,
      flag: null,
      providerName: provider.name,
      latencyMs: Date.now() - startedAt,
    };
  }
}
