import { formatHsCode } from '@tariffos/shared-types';
import { evaluateLexicalMerceologyGuard } from '../merceology-gate/lexical-merceology-guard.js';
import { buildMerceologicalSheet } from './merceological-hitl.js';
import { hasRichAttachedSpecs } from './orchestrator-helpers.js';
import {
  MEDIUM_CONFIDENCE_THRESHOLD,
  type InvoiceItemInput,
  type RgiModelOutput,
  type TariffCandidateRecord,
} from './types.js';

const INSUFFICIENT_SPEC_CONFIDENCE_CAP = 68;
const ALT_INJECTED_CONFIDENCE_PCT = 55;
export const INSUFFICIENT_SPEC_SOURCE = 'Insufficient Technical Specs';
const PURE_CHEMICAL_CHAPTERS = new Set(['28', '29']);
const FORMULATION_CHAPTERS = new Set(['21', '38']);
const CHEMICAL_PURITY_EVIDENCE_REGEX =
  /(?:\bpureza\b|\bpurity\b|\b9[5-9](?:[.,]\d+)?%(?!\w)|\bgrado\s+(?:reactivo|farmac[eé]utico)\b|\bp\.a\.(?!\w)|\busp\b|\bnf\b|\bcas\s*[:#-]?\s*\d|\bconstituc[ií][oó]n\s+qu[ií]mica\b|\bcertificado\s+de\s+an[aá]lisis\b|\bcoa\b|\banhidr[oa]\b|\bmonohidratad[oa]\b|\baislad[oa]\b|\bpur[oa]\b|\bsin\s+mezclar\b)/i;
const COMMERCIAL_FOOD_CHEMICAL_HINT_REGEX = /\b(?:grado\s+alimenticio|food\s+grade|uso\s+alimenticio)\b/i;

function dedupInjectedAlternatives(
  sourceCandidates: TariffCandidateRecord[],
  existingAltCodes: Set<string>,
  maxCount: number,
  buildReason: (c: TariffCandidateRecord) => { whyApply: string; whyNot: string },
) {
  const out = [];
  for (const c of sourceCandidates) {
    const key = c.hsCode.replace(/\D/g, '');
    if (!key || existingAltCodes.has(key)) continue;
    existingAltCodes.add(key);
    const { whyApply, whyNot } = buildReason(c);
    out.push({
      code: formatHsCode(c.hsCode),
      desc: c.description,
      confLevel: 'medio' as const,
      confPct: ALT_INJECTED_CONFIDENCE_PCT,
      whyApply,
      whyNot,
    });
    if (out.length >= maxCount) break;
  }
  return out;
}

function appendUnresolvedIfMissing(rgi: RgiModelOutput, questionText: string) {
  if (rgi.unresolved.some((u) => u.source === INSUFFICIENT_SPEC_SOURCE)) {
    return rgi.unresolved;
  }
  return [
    ...rgi.unresolved,
    { item: questionText, source: INSUFFICIENT_SPEC_SOURCE, resolved: false },
  ];
}

function applyCrossChapterChemicalPurityGuard(
  item: InvoiceItemInput,
  rgi: RgiModelOutput,
  candidates: TariffCandidateRecord[],
  chosenDigits: string,
): RgiModelOutput | null {
  const chosenChapter = chosenDigits.slice(0, 2);
  if (!PURE_CHEMICAL_CHAPTERS.has(chosenChapter)) return null;
  if (CHEMICAL_PURITY_EVIDENCE_REGEX.test(item.description)) return null;

  const formulationCandidates = candidates.filter((c) =>
    FORMULATION_CHAPTERS.has(c.hsCode.replace(/\D/g, '').slice(0, 2)),
  );
  if (formulationCandidates.length === 0 && !COMMERCIAL_FOOD_CHEMICAL_HINT_REGEX.test(item.description)) {
    return null;
  }

  const cappedPct = Math.min(rgi.confidencePct, INSUFFICIENT_SPEC_CONFIDENCE_CAP);
  const existingAltCodes = new Set(rgi.alternatives.map((a) => a.code.replace(/\D/g, '')));
  existingAltCodes.add(chosenDigits);

  const injectedAlternatives = dedupInjectedAlternatives(formulationCandidates, existingAltCodes, 2, (c) => ({
    whyApply: `Alternativa de preparación/mezcla en Cap. ${c.hsCode.replace(/\D/g, '').slice(0, 2)} si el producto contiene aditivos o no es sustancia aislada.`,
    whyNot: 'Requiere Certificado de Análisis (COA) para confirmar pureza química aislada.',
  }));

  return {
    ...rgi,
    confidenceLevel: cappedPct < MEDIUM_CONFIDENCE_THRESHOLD ? 'Bajo' : 'Medio',
    confidencePct: cappedPct,
    alternatives: [...rgi.alternatives, ...injectedAlternatives],
    unresolved: appendUnresolvedIfMissing(
      rgi,
      `Solicitar Certificado de Análisis (COA) o ficha técnica que confirme sustancia química aislada de constitución definida (Nota 1 Cap. ${chosenChapter}) frente a preparación o mezcla formulada.`,
    ),
  };
}

/**
 * Deterministic anti-hallucination guard (Audit Test 3):
 * When an unverified commercial description lacks critical merceological attributes
 * (material, operating principle, composition) AND multiple sibling 6-digit subheadings
 * compete under the same 4-digit heading without web/broker confirmation, prevent the
 * LLM from claiming High (>=85%) certainty on a single 10-digit code.
 */
export function applyInsufficientSpecGuard(
  item: InvoiceItemInput,
  rgi: RgiModelOutput,
  candidates: TariffCandidateRecord[],
  webContext?: string,
): RgiModelOutput {
  if (webContext || item.brokerNote?.trim() || hasRichAttachedSpecs(item.description)) {
    return rgi;
  }

  const chosenDigits = rgi.hsCode.replace(/\D/g, '');
  const lexicalTrap = evaluateLexicalMerceologyGuard(item.description);
  if (lexicalTrap) {
    const cappedPct = Math.min(rgi.confidencePct, INSUFFICIENT_SPEC_CONFIDENCE_CAP);
    const lexicalQuestion = lexicalTrap.questions[0]?.question ?? 'Faltan atributos merceológicos discriminantes.';
    return {
      ...rgi,
      confidenceLevel: cappedPct < MEDIUM_CONFIDENCE_THRESHOLD ? 'Bajo' : 'Medio',
      confidencePct: cappedPct,
      unresolved: appendUnresolvedIfMissing(rgi, lexicalQuestion),
    };
  }

  const purityGuarded = applyCrossChapterChemicalPurityGuard(item, rgi, candidates, chosenDigits);
  if (purityGuarded) {
    return purityGuarded;
  }

  const heading4 = chosenDigits.slice(0, 4);
  if (heading4.length < 4) return rgi;

  const sameHeadingCandidates = candidates.filter(
    (c) => c.hsCode.replace(/\D/g, '').slice(0, 4) === heading4,
  );
  const distinctSubheadings6 = new Set(
    sameHeadingCandidates.map((c) => c.hsCode.replace(/\D/g, '').slice(0, 6)).filter((s) => s.length === 6),
  );
  if (distinctSubheadings6.size < 2) {
    return rgi;
  }

  const sheet = buildMerceologicalSheet({
    description: item.description,
    ...(rgi.merceologicalAttributes ? { attributesOverride: rgi.merceologicalAttributes } : {}),
  });
  const criticalFilled = sheet.attributes.filter(
    (a) =>
      a.critical &&
      a.provenance !== 'missing' &&
      a.provenance !== 'inferred' &&
      a.value.trim().length > 0,
  );
  if (criticalFilled.length >= 2) {
    return rgi;
  }

  const cappedPct = Math.min(rgi.confidencePct, INSUFFICIENT_SPEC_CONFIDENCE_CAP);
  const existingAltCodes = new Set(rgi.alternatives.map((a) => a.code.replace(/\D/g, '')));
  existingAltCodes.add(chosenDigits);

  const injectedAlternatives = dedupInjectedAlternatives(sameHeadingCandidates, existingAltCodes, 3, () => ({
    whyApply: `Subpartida candidata dentro de la partida ${heading4.slice(0, 2)}.${heading4.slice(2)} pendiente de atributos técnicos.`,
    whyNot: 'Faltan especificaciones técnicas del fabricante/proveedor en el documento.',
  }));

  const missingLabels = sheet.attributes
    .filter((a) => a.critical && (a.provenance === 'missing' || a.provenance === 'inferred'))
    .map((a) => a.label.toLowerCase());
  const questionText =
    missingLabels.length > 0
      ? `Solicitar al proveedor ficha técnica que confirme ${missingLabels.join(', ')} para definir subpartida exacta dentro de la partida ${heading4.slice(0, 2)}.${heading4.slice(2)}.`
      : `Solicitar al proveedor ficha técnica (material constitutivo y principio de accionamiento) para desempatar la partida ${heading4.slice(0, 2)}.${heading4.slice(2)}.`;

  return {
    ...rgi,
    confidenceLevel: cappedPct < MEDIUM_CONFIDENCE_THRESHOLD ? 'Bajo' : 'Medio',
    confidencePct: cappedPct,
    alternatives: [...rgi.alternatives, ...injectedAlternatives],
    unresolved: appendUnresolvedIfMissing(rgi, questionText),
  };
}
