import type { ClassificationLinePayload, ComplianceFlag } from '@tariffos/shared-types';
import type { ItemPreTriageResult, LikelyOgaDomainChoice, SaSectionHintChoice } from './pre-gate.js';
import type { PipelineRunOptions, TariffCandidateRecord } from './types.js';

const MERCEOLOGY_BYPASS_MIN_CONFIDENCE = 0.85;
const SA_SECTION_BOOST_MIN_CONFIDENCE = 0.85;
const SA_SECTION_SCORE_BOOST = 0.06;
const OGA_BLOCK_TIER1_MIN_CONFIDENCE = 0.8;

const SA_SECTION_CHAPTER_RANGES: Record<Exclude<SaSectionHintChoice, 'other'>, readonly [number, number]> = {
  food_agri_01_24: [1, 24],
  chemicals_28_38: [28, 38],
  plastics_39_40: [39, 40],
  textiles_50_63: [50, 63],
  metals_72_83: [72, 83],
  machinery_84_85: [84, 85],
  vehicles_86_89: [86, 89],
  instruments_90: [90, 90],
};

const OGA_DOMAIN_LABELS: Record<Exclude<LikelyOgaDomainChoice, 'none'>, string> = {
  telecom_conatel: 'CONATEL (Homologación Telecom)',
  health_mpps: 'MPPS / SACS (Permiso Sanitario)',
  agro_insai: 'INSAI (Permiso Fito/Zoosanitario)',
  chemical_controlled: 'Químico Controlado / Precursor',
};

export function shouldBypassMerceologyLlm(preTriage: ItemPreTriageResult): boolean {
  return (
    preTriage.merceologySufficiency === 'sufficient_for_rgi' &&
    (preTriage.merceologyConfidence ?? 0) >= MERCEOLOGY_BYPASS_MIN_CONFIDENCE
  );
}

export function applySaSectionBoost(
  candidates: TariffCandidateRecord[],
  preTriage: ItemPreTriageResult,
): TariffCandidateRecord[] {
  const hint = preTriage.saSectionHint;
  if (!hint || hint === 'other' || (preTriage.saSectionConfidence ?? 0) < SA_SECTION_BOOST_MIN_CONFIDENCE) {
    return candidates;
  }
  const [minCh, maxCh] = SA_SECTION_CHAPTER_RANGES[hint];
  return candidates
    .map((c) => {
      const ch = Number.parseInt(c.hsCode.replace(/\D/g, '').slice(0, 2), 10);
      if (!Number.isFinite(ch) || ch < minCh || ch > maxCh || typeof c.score !== 'number') {
        return c;
      }
      return { ...c, score: Number((c.score + SA_SECTION_SCORE_BOOST).toFixed(4)) };
    })
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}

export function shouldBlockTier1ForOga(preTriage: ItemPreTriageResult): boolean {
  return (
    Boolean(preTriage.likelyOgaDomain) &&
    preTriage.likelyOgaDomain !== 'none' &&
    (preTriage.ogaConfidence ?? 0) >= OGA_BLOCK_TIER1_MIN_CONFIDENCE
  );
}

export function buildOgaPreventiveFlag(preTriage: ItemPreTriageResult): ComplianceFlag | null {
  if (!shouldBlockTier1ForOga(preTriage) || !preTriage.likelyOgaDomain || preTriage.likelyOgaDomain === 'none') {
    return null;
  }
  const label = OGA_DOMAIN_LABELS[preTriage.likelyOgaDomain];
  const pct = Math.round((preTriage.ogaConfidence ?? 0) * 100);
  return {
    type: 'warn',
    title: `Radar OGA Preventivo (${label})`,
    text: `System One detectó posible dominio regulado (${pct}% confianza). Validar permisos y notas legales aplicables antes del despacho.`,
  };
}

export function shouldSkipQueryRewrite(
  preTriage: ItemPreTriageResult,
  candidates: TariffCandidateRecord[],
): boolean {
  return preTriage.groundingNeed === 'missing_physical_specs' && candidates.length > 0;
}

export function buildDecisionTelemetry(
  preTriage: ItemPreTriageResult,
  options: PipelineRunOptions,
  merceologyBypassed: boolean,
): ClassificationLinePayload['decisionTelemetry'] | undefined {
  if (!preTriage.providerName) return undefined;

  const groundingDecision = preTriage.groundingNeed
    ? preTriage.groundingNeed === 'skip' && !options.deepMode
      ? ('skipped_by_decision' as const)
      : ('triggered_by_decision' as const)
    : ('heuristic_fallback' as const);

  const rgiComplexityRoute = options.deepMode
    ? ('explicit_deep' as const)
    : preTriage.rgiComplexity === 'ambiguous_notes' || preTriage.rgiComplexity === 'multi_component_kit'
      ? ('deep_escalated' as const)
      : ('standard_fast' as const);

  return {
    provider: preTriage.providerName,
    latencyMs: preTriage.latencyMs,
    groundingDecision,
    rgiComplexityRoute,
    ...(preTriage.saSectionHint ? { saSectionHint: preTriage.saSectionHint } : {}),
    ...(preTriage.likelyOgaDomain ? { likelyOgaDomain: preTriage.likelyOgaDomain } : {}),
    ...(merceologyBypassed ? { merceologyBypassed: true } : {}),
  };
}
