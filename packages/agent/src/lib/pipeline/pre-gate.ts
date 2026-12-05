import type { ComplianceFlag } from '@tariffos/shared-types';
import type { DecisionProvider } from '../decision/provider.js';
import type { InvoiceItemInput } from './types.js';

export type GroundingNeedChoice = 'skip' | 'brand_or_model_lookup' | 'missing_physical_specs';
export type RgiComplexityChoice = 'standard_fast' | 'ambiguous_notes' | 'multi_component_kit';

export interface PreGateResult {
  blocked: boolean;
  category: string;
  confidence: number;
  flag: ComplianceFlag | null;
}

export interface ItemPreTriageResult extends PreGateResult {
  groundingNeed?: GroundingNeedChoice;
  rgiComplexity?: RgiComplexityChoice;
  providerName?: string;
  latencyMs: number;
}

const PROHIBITED_CATEGORIES: Record<string, string> = {
  allowed: 'Normal commercial goods with no apparent import prohibition or dual-use restriction.',
  prohibited_tariff: 'Goods explicitly prohibited from import in the national tariff (e.g., narcotics, illicit weapons, counterfeit currency, hazardous waste).',
  restricted_dual_use: 'Controlled precursors, explosives, military/dual-use equipment, or sanctioned strategic goods requiring special state authorization.',
};

const GROUNDING_NEED_CATEGORIES: Record<GroundingNeedChoice, string> = {
  skip: 'Commercial description is already clear enough for HS tariff retrieval without external web search.',
  brand_or_model_lookup: 'Contains opaque brand names, part numbers, or commercial model codes requiring web spec lookup.',
  missing_physical_specs: 'Very brief or vague description where web specs could clarify physical nature/function.',
};

const RGI_COMPLEXITY_CATEGORIES: Record<RgiComplexityChoice, string> = {
  standard_fast: 'Single-function standard good with straightforward HS heading mapping.',
  ambiguous_notes: 'Potentially governed by tricky Chapter/Section exclusion notes, parts/accessories rules, or multi-material classification.',
  multi_component_kit: 'Set, assortment, composite machine, or multi-component kit requiring RGI 3 analysis.',
};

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
      },
    });

    const compliance = answers.compliance;
    const picked = compliance?.choice || 'allowed';
    const confidence = typeof compliance?.confidence === 'number' ? compliance.confidence : 0;
    const blocked = picked !== 'allowed' && confidence >= PRE_GATE_CONFIDENCE_THRESHOLD;
    const groundingChoice = answers.groundingNeed?.choice as GroundingNeedChoice | undefined;
    const complexityChoice = answers.rgiComplexity?.choice as RgiComplexityChoice | undefined;

    return {
      blocked,
      category: picked,
      confidence,
      flag: blocked ? buildBlockedFlag(picked, confidence) : null,
      groundingNeed: groundingChoice && groundingChoice in GROUNDING_NEED_CATEGORIES ? groundingChoice : undefined,
      rgiComplexity: complexityChoice && complexityChoice in RGI_COMPLEXITY_CATEGORIES ? complexityChoice : undefined,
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
