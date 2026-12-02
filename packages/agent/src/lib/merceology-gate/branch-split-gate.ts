import type { TariffCandidateRecord } from '../pipeline/types.js';
import { detectDeterministicBranchSplit } from './branch-split-rules.js';
import { SufficiencyVerdictSchema, type SufficiencyVerdict } from './merceology-gate.schema.js';

export { detectDeterministicBranchSplit } from './branch-split-rules.js';

export interface BranchSplitGateInput {
  description: string;
  candidates: TariffCandidateRecord[];
  runStructuredGate?: (prompt: string) => Promise<unknown>;
}

/**
 * Builds the jurisdiction-agnostic WCO anti-hallucination prompt for Filter 2
 * (Tariff Sub-Tree Branch Split Gate).
 */
export function buildBranchSplitGatePrompt(
  description: string,
  candidates: TariffCandidateRecord[],
): string {
  const candidateLines = candidates
    .slice(0, 20)
    .map((c) => `- ${c.hsCode}: ${c.description}`)
    .join('\n');

  return [
    'Eres un auditor merceológico de suficiencia arancelaria (Sistema Armonizado OMA, agnóstico de país).',
    'Evalúa si la descripción comercial contiene TODOS los atributos discriminantes para colapsar a una única subpartida sin adivinar.',
    '',
    'LEYES ANTI-ALUCINACIÓN OBLIGATORIAS:',
    '1. CERO SUPUESTOS: Prohibido asumir material, potencia (W/kW), voltaje, % de mezcla, estructura celular o acondicionamiento minorista si no está escrito literalmente en el input.',
    '2. PROHIBICIÓN DE LA TRAMPA RESIDUAL ("Los demás" / "Other" / ".90"): Prohibido elegir una subpartida residual por desconocimiento; solo aplica si se prueba positivamente que las específicas hermanas quedan excluidas.',
    '3. PARTES Y SURTIDOS: Respeta Nota 2 Secc. XV (partes de uso general), Nota 2 Secc. XVI / XVII y RGI 3(b) (surtidos heterogéneos sin desglose).',
    '',
    `Descripción comercial: "${description}"`,
    '',
    'Candidatos del arancel oficial:',
    candidateLines || '(sin candidatos recuperados)',
    '',
    'Devuelve JSON estricto cumpliendo SufficiencyVerdictSchema (status: "SUFFICIENT" | "NEEDS_MERCEOLOGY_HITL").',
  ].join('\n');
}

/**
 * Filter 2: Evaluates tariff sub-tree sufficiency before Tier 2 RGI reasoning.
 */
export async function evaluateBranchSplitGate(
  input: BranchSplitGateInput,
): Promise<SufficiencyVerdict> {
  const deterministicHit = detectDeterministicBranchSplit(input.description);
  if (deterministicHit) return deterministicHit;

  if (input.runStructuredGate) {
    const prompt = buildBranchSplitGatePrompt(input.description, input.candidates);
    const raw = await input.runStructuredGate(prompt);
    const parsed = SufficiencyVerdictSchema.safeParse(raw);
    if (parsed.success) return parsed.data;
  }

  return {
    status: 'SUFFICIENT',
    normalizedMerceology: {
      identity: input.description.trim(),
      technicalSpecs: [],
    },
  };
}
