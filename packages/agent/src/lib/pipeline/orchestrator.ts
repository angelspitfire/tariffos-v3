import { formatHsCode, type ClassificationLinePayload } from '@tariffos/shared-types';
import { calculateDeterministicDuties } from './duties.js';
import { deduplicateInvoiceItems } from './dedup.js';
import { expandSiblingsForRgi, filterLegalNotesByChapter, retrieveHybridCandidates } from './hybrid-retrieval.js';
import { applyInsufficientSpecGuard } from './insufficient-spec-guard.js';
import { buildMerceologicalSheet } from './merceological-hitl.js';
import {
  UNVERIFIED_CONFIDENCE_CAP,
  appendAuditUnresolved, buildProhibitedPayload, buildTier0Payload, buildTier1Payload,
  canUseTier1FastPath, filterAlternativesToVerifiedPool, hasRichAttachedSpecs, isShortDescription,
  mergeTariffFlags, projectToLine,
} from './orchestrator-helpers.js';
import { runCompliancePreGate } from './pre-gate.js';
import { auditTariffAgainstOfficialSchedule } from './tariff-validator.js';
import {
  DEFAULT_MAX_WEB_GROUNDING_STANDARD,
  type BatchPipelineResult, type InvoiceItemInput, type PipelinePorts, type PipelineRunOptions,
} from './types.js';

const DEFAULT_BATCH_CONCURRENCY = 5;
const MAX_CANDIDATES_FOR_NOTES = 3;
const REWRITE_SCORE_THRESHOLD = 0.72;

export interface GroundingBudget {
  remaining: number;
  used: number;
}

async function classifyUniqueItem(
  item: InvoiceItemInput,
  ports: PipelinePorts,
  options: PipelineRunOptions,
  budget: GroundingBudget,
): Promise<ClassificationLinePayload> {
  // 1. Pre-Gate Compliance (System One)
  options.onProgress?.({ stage: 'pre_gate', label: 'Validación Compliance Pre-Gate', progressPct: 15 });
  const preGate = await runCompliancePreGate(item, options.countryCode, ports.decisionProvider);
  if (preGate.blocked && preGate.flag) {
    return buildProhibitedPayload(item, preGate.flag, preGate.confidence);
  }

  // 2 & 3. Run Tier 0 SKU lookup + Hybrid Retrieval concurrently
  options.onProgress?.({ stage: 'sku_lookup', label: 'Consultando precedentes SKU', progressPct: 30 });
  const precedentKey = item.sku?.trim() || item.description;
  const [precedent, candidates] = await Promise.all([
    ports.findSkuPrecedent(options.tenantId, precedentKey),
    (async () => {
      options.onProgress?.({ stage: 'hybrid_retrieval', label: 'Recuperando candidatas NCM oficiales', progressPct: 50 });
      return retrieveHybridCandidates(ports, options.countryCode, item.description);
    })(),
  ]);

  if (precedent?.approvedByBroker) {
    const verified = await ports.verifyHsCode(options.countryCode, precedent.hsCode);
    const audit = auditTariffAgainstOfficialSchedule({ proposedHsCode: precedent.hsCode }, verified);
    if (verified && audit.codeDigitsMatch) {
      return buildTier0Payload(item, precedent, verified, audit, options.countryCode);
    }
  }

  const topCandidate = candidates[0];
  if (topCandidate && canUseTier1FastPath(candidates)) {
    const verified = await ports.verifyHsCode(options.countryCode, topCandidate.hsCode);
    const audit = auditTariffAgainstOfficialSchedule({ proposedHsCode: topCandidate.hsCode }, verified);
    if (verified && audit.codeDigitsMatch) {
      return buildTier1Payload(item, topCandidate, verified, audit, options.countryCode);
    }
  }

  // 4. Optional SA Query Rewrite rescue when initial retrieval has low confidence (brands / English jargon)
  let effectiveCandidates = candidates;
  if (
    ports.rewriteQueryForTariff &&
    (candidates.length === 0 || (candidates[0]?.score ?? 0) < REWRITE_SCORE_THRESHOLD)
  ) {
    const rewritten = await ports.rewriteQueryForTariff({
      description: item.description,
      countryCode: options.countryCode,
    });
    if (rewritten) {
      const headingHint = rewritten.candidateHeadings4[0] ?? '';
      const rewrittenQuery = [headingHint, rewritten.saDescription, ...rewritten.saTerms]
        .filter(Boolean)
        .join(' ');
      const rescued = await retrieveHybridCandidates(ports, options.countryCode, rewrittenQuery);
      if (rescued.length > 0) {
        const seenCodes = new Set(rescued.map((c) => c.hsCode.replace(/\D/g, '')));
        effectiveCandidates = [
          ...rescued,
          ...candidates.filter((c) => !seenCodes.has(c.hsCode.replace(/\D/g, ''))),
        ];
      }
    }
  }

  // 4b. Optional Web Grounding (bounded in Standard mode, skipped when specs are already attached)
  let webContext: string | undefined;
  const needsGrounding =
    Boolean(options.deepMode) ||
    (!hasRichAttachedSpecs(item.description) && isShortDescription(item.description));
  if (needsGrounding && ports.fetchWebSpecs && budget.remaining > 0) {
    budget.remaining -= 1;
    budget.used += 1;
    webContext = (await ports.fetchWebSpecs(item.description)) ?? undefined;
  }

  // 5. Tier 2: Expand sibling 6-digit subheadings, RGI 1 -> 6 Reasoning, Legal Notes & Audit
  options.onProgress?.({ stage: 'rgi_reasoning', label: 'Aplicando recorrido RGI 1 → 6', progressPct: 72 });
  const rgiCandidates = await expandSiblingsForRgi(ports, options.countryCode, effectiveCandidates);

  const topCandidates = rgiCandidates.slice(0, MAX_CANDIDATES_FOR_NOTES);
  const prefixes = [...new Set(topCandidates.map((c) => c.hsCode.slice(0, 4)))];
  const noteBatches = await Promise.all(prefixes.map((p) => ports.getLegalNotes(options.countryCode, p)));
  const notes = filterLegalNotesByChapter(
    noteBatches.flat(),
    topCandidates.map((c) => c.hsCode),
  );

  const rawRgi = await ports.runRgiReasoning({
    item,
    candidates: rgiCandidates,
    notes,
    webContext,
    deepMode: Boolean(options.deepMode),
    countryCode: options.countryCode,
  });
  let rgi = applyInsufficientSpecGuard(item, rawRgi, rgiCandidates, webContext);

  options.onProgress?.({ stage: 'verifying_tariff', label: 'Verificando código en Arancel Oficial y tributos', progressPct: 90 });
  let verified = await ports.verifyHsCode(options.countryCode, rgi.hsCode);
  let audit = auditTariffAgainstOfficialSchedule({ proposedHsCode: rgi.hsCode }, verified);

  if ((!verified || !audit.codeDigitsMatch) && rgiCandidates.length > 0) {
    const allowedCodes = rgiCandidates.slice(0, 12).map((c) => c.hsCode).join(', ');
    const retryRaw = await ports.runRgiReasoning({
      item,
      candidates: rgiCandidates,
      notes,
      webContext,
      deepMode: Boolean(options.deepMode),
      countryCode: options.countryCode,
      correctionFeedback: `El código propuesto "${rgi.hsCode}" no existe en el arancel oficial vigente (${options.countryCode}). Selecciona hsCode estrictamente de esta lista verificada: [${allowedCodes}].`,
    });
    rgi = applyInsufficientSpecGuard(item, retryRaw, rgiCandidates, webContext);
    verified = await ports.verifyHsCode(options.countryCode, rgi.hsCode);
    audit = auditTariffAgainstOfficialSchedule({ proposedHsCode: rgi.hsCode }, verified);
  }

  const fallbackRecord = verified ?? {
    hsCode: rgi.hsCode,
    description: 'Unverified HS code — manual tariff check required',
    adValoremRate: 0,
    ivaRate: 0,
    unit: item.unit ?? 'u',
  };

  const formattedHsCode = formatHsCode(fallbackRecord.hsCode);
  const isVerified = Boolean(verified && audit.codeDigitsMatch);
  const baseFlags = mergeTariffFlags(rgi.flags, fallbackRecord, audit, {
    countryCode: options.countryCode,
    originCountry: item.originCountry,
  });
  const flags = isVerified
    ? baseFlags
    : [
        ...baseFlags,
        {
          type: 'warn' as const,
          title: 'Código no verificado en Arancel Oficial',
          text: `El código ${formattedHsCode} no fue encontrado en la tabla oficial vigente (${options.countryCode}). Requiere selección manual antes de declarar.`,
        },
      ];
  const unresolved = appendAuditUnresolved(rgi.unresolved, formattedHsCode, audit);
  const confidencePct = isVerified
    ? rgi.confidencePct
    : Math.min(rgi.confidencePct, UNVERIFIED_CONFIDENCE_CAP);
  const filteredAlternatives = filterAlternativesToVerifiedPool(rgi.alternatives, rgiCandidates);
  const merceologicalSheet = buildMerceologicalSheet({
    description: item.description,
    ...(rgi.merceologicalAttributes ? { attributesOverride: rgi.merceologicalAttributes } : {}),
    webSearchTriggered: Boolean(webContext),
  });

  return {
    lineId: item.lineId,
    product: item.description,
    hsCode: formattedHsCode,
    officialDescription: fallbackRecord.description,
    originCountry: item.originCountry,
    confidenceLevel: isVerified ? rgi.confidenceLevel : 'Bajo',
    confidencePct,
    confidenceReason: rgi.confidenceReason,
    rgiSteps: rgi.rgiSteps,
    alternatives: filteredAlternatives.map((alt) => ({ ...alt, code: formatHsCode(alt.code) })),
    rejected: rgi.rejected.map((rej) => ({ ...rej, code: formatHsCode(rej.code) })),
    flags,
    unresolved,
    duties: calculateDeterministicDuties(item.cifValue, fallbackRecord),
    tierUsed: 'tier2_rgi',
    verifiedAgainstDb: isVerified,
    modelUsed: rgi.modelUsed,
    merceologicalSheet,
    ...(rgi.tokenUsage ? { tokenUsage: rgi.tokenUsage } : {}),
  };
}

/**
 * Run the unified pipeline over an invoice batch with deduplication,
 * hybrid retrieval, bounded web grounding, and deterministic duty calculation per line.
 */
export async function classifyInvoiceBatch(
  items: InvoiceItemInput[],
  ports: PipelinePorts,
  options: PipelineRunOptions,
): Promise<BatchPipelineResult> {
  const groups = deduplicateInvoiceItems(items);
  const maxGrounding =
    options.maxWebGrounding ??
    (options.deepMode ? Number.MAX_SAFE_INTEGER : DEFAULT_MAX_WEB_GROUNDING_STANDARD);

  const budget: GroundingBudget = { remaining: maxGrounding, used: 0 };
  const resultsByLine = new Map<string, ClassificationLinePayload>();

  let blockedByPreGate = 0;
  let tier0Hits = 0;
  let tier1Hits = 0;
  let tier2Hits = 0;

  for (let i = 0; i < groups.length; i += DEFAULT_BATCH_CONCURRENCY) {
    const chunk = groups.slice(i, i + DEFAULT_BATCH_CONCURRENCY);
    const chunkResults = await Promise.all(
      chunk.map(async (group) => ({
        group,
        classified: await classifyUniqueItem(group.representative, ports, options, budget),
      })),
    );

    for (const { group, classified } of chunkResults) {
      if (classified.tierUsed === 'pre_gate_blocked') blockedByPreGate += group.members.length;
      if (classified.tierUsed === 'tier0_sku') tier0Hits += group.members.length;
      if (classified.tierUsed === 'tier1_fast') tier1Hits += group.members.length;
      if (classified.tierUsed === 'tier2_rgi') tier2Hits += group.members.length;

      for (const member of group.members) {
        resultsByLine.set(member.lineId, projectToLine(classified, member, classified.duties));
      }
    }
  }

  return {
    lines: items.map((item) => resultsByLine.get(item.lineId)!),
    stats: {
      totalLines: items.length,
      uniqueItems: groups.length,
      blockedByPreGate,
      tier0Hits,
      tier1Hits,
      tier2Hits,
      webGroundingUsed: budget.used,
    },
  };
}
