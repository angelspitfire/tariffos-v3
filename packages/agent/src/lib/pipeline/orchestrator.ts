import type { ClassificationLinePayload } from '@tariffos/shared-types';
import { deduplicateInvoiceItems } from './dedup.js';
import { expandSiblingsForRgi, filterLegalNotesByChapter, retrieveHybridCandidates } from './hybrid-retrieval.js';
import {
  buildProhibitedPayload, buildTier0Payload, buildTier1Payload,
  canUseTier1FastPath, hasRichAttachedSpecs, isShortDescription, projectToLine,
} from './orchestrator-helpers.js';
import {
  buildTier2Payload, rescueCandidatesWithQueryRewrite, runTier2WithVerification,
} from './orchestrator-tier2.js';
import { runMerceologySufficiencyGate } from '../merceology-gate/hitl-payload.js';
import { runItemPreTriage } from './pre-gate.js';
import { auditTariffAgainstOfficialSchedule } from './tariff-validator.js';
import {
  DEFAULT_MAX_WEB_GROUNDING_STANDARD,
  type BatchPipelineResult, type InvoiceItemInput, type PipelinePorts, type PipelineRunOptions,
} from './types.js';

const DEFAULT_BATCH_CONCURRENCY = 5;
const MAX_CANDIDATES_FOR_NOTES = 3;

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
  // 1, 2 & 3. Run Pre-Gate Compliance (System One), Tier 0 SKU lookup, and Hybrid Retrieval concurrently
  options.onProgress?.({ stage: 'pre_gate', label: 'Validación Compliance Pre-Gate', progressPct: 15 });
  options.onProgress?.({ stage: 'sku_lookup', label: 'Consultando precedentes SKU', progressPct: 30 });
  const precedentKey = item.sku?.trim() || item.description;
  const [preGate, precedent, candidates] = await Promise.all([
    runItemPreTriage(item, options.countryCode, ports.decisionProvider),
    ports.findSkuPrecedent(options.tenantId, precedentKey),
    (async () => {
      options.onProgress?.({ stage: 'hybrid_retrieval', label: 'Recuperando candidatas NCM oficiales', progressPct: 50 });
      return retrieveHybridCandidates(ports, options.countryCode, item.description);
    })(),
  ]);

  if (preGate.blocked && preGate.flag) {
    return buildProhibitedPayload(item, preGate.flag, preGate.confidence);
  }

  const groundingDecision = preGate.groundingNeed
    ? preGate.groundingNeed === 'skip' && !options.deepMode
      ? ('skipped_by_decision' as const)
      : ('triggered_by_decision' as const)
    : ('heuristic_fallback' as const);

  const rgiComplexityRoute = options.deepMode
    ? ('explicit_deep' as const)
    : preGate.rgiComplexity === 'ambiguous_notes' || preGate.rgiComplexity === 'multi_component_kit'
      ? ('deep_escalated' as const)
      : ('standard_fast' as const);

  const decisionTelemetry = preGate.providerName
    ? {
        provider: preGate.providerName,
        latencyMs: preGate.latencyMs,
        groundingDecision,
        rgiComplexityRoute,
      }
    : undefined;

  const withTelemetry = (payload: ClassificationLinePayload): ClassificationLinePayload =>
    decisionTelemetry ? { ...payload, decisionTelemetry } : payload;

  if (precedent?.approvedByBroker) {
    const verified = await ports.verifyHsCode(options.countryCode, precedent.hsCode);
    const audit = auditTariffAgainstOfficialSchedule({ proposedHsCode: precedent.hsCode }, verified);
    if (verified && audit.codeDigitsMatch) {
      return withTelemetry(buildTier0Payload(item, precedent, verified, audit, options.countryCode));
    }
  }

  // 3b. Run Merceological Sufficiency Gate unconditionally BEFORE Tier 1 Fast-Path
  const pendingMerceology = await runMerceologySufficiencyGate(
    item,
    item.description,
    candidates,
    ports.evaluateMerceologyGate,
  );
  if (pendingMerceology) return withTelemetry(pendingMerceology);

  const topCandidate = candidates[0];
  if (topCandidate && canUseTier1FastPath(candidates)) {
    const verified = await ports.verifyHsCode(options.countryCode, topCandidate.hsCode);
    const audit = auditTariffAgainstOfficialSchedule({ proposedHsCode: topCandidate.hsCode }, verified);
    if (verified && audit.codeDigitsMatch) {
      return withTelemetry(buildTier1Payload(item, topCandidate, verified, audit, options.countryCode));
    }
  }

  // 4. Optional SA Query Rewrite rescue when initial retrieval has low confidence (brands / English jargon)
  const effectiveCandidates = await rescueCandidatesWithQueryRewrite(
    item,
    candidates,
    ports,
    options.countryCode,
  );

  // 4b. Optional Web Grounding (governed by Decision Model when available, else heuristic)
  let webContext: string | undefined;
  const needsGrounding = preGate.groundingNeed
    ? Boolean(options.deepMode) || preGate.groundingNeed !== 'skip'
    : Boolean(options.deepMode) ||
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

  const effectiveOptions: PipelineRunOptions =
    rgiComplexityRoute === 'deep_escalated' && options.deepMode === undefined
      ? { ...options, deepMode: true }
      : options;

  const { rgi, verified, audit } = await runTier2WithVerification({
    item,
    rgiCandidates,
    notes,
    webContext,
    ports,
    options: effectiveOptions,
  });

  return withTelemetry(
    buildTier2Payload({
      item,
      rgi,
      verified,
      audit,
      rgiCandidates,
      countryCode: options.countryCode,
      webContext,
    }),
  );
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
  const groups = options.skipDedup
    ? items.map((item) => ({ key: item.lineId, representative: item, members: [item] }))
    : deduplicateInvoiceItems(items);
  const maxGrounding =
    options.maxWebGrounding ??
    (options.deepMode ? Number.MAX_SAFE_INTEGER : DEFAULT_MAX_WEB_GROUNDING_STANDARD);

  const budget: GroundingBudget = { remaining: maxGrounding, used: 0 };
  const resultsByLine = new Map<string, ClassificationLinePayload>();

  let blockedByPreGate = 0;
  let pendingMerceology = 0;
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
      if (classified.tierUsed === 'pending_merceology') pendingMerceology += group.members.length;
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
      pendingMerceology,
      tier0Hits,
      tier1Hits,
      tier2Hits,
      webGroundingUsed: budget.used,
    },
  };
}
