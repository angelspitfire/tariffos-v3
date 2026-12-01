import { retrieveHybridCandidates } from './hybrid-retrieval.js';
import { applyInsufficientSpecGuard } from './insufficient-spec-guard.js';
import { buildTier2Payload } from './orchestrator-tier2-payload.js';
import { auditTariffAgainstOfficialSchedule, type TariffAuditResult } from './tariff-validator.js';

export { buildTier2Payload };
import {
  MAX_CANDIDATES_FOR_LLM,
  type InvoiceItemInput,
  type LegalNoteRecord,
  type PipelinePorts,
  type PipelineRunOptions,
  type RgiModelOutput,
  type TariffCandidateRecord,
} from './types.js';

const REWRITE_SCORE_THRESHOLD = 0.85;
const MAX_REWRITE_HEADINGS = 3;

/** Rewrites low-confidence commercial queries into SA terminology and prepends rescued candidates. */
export async function rescueCandidatesWithQueryRewrite(
  item: InvoiceItemInput,
  candidates: TariffCandidateRecord[],
  ports: PipelinePorts,
  countryCode: string,
): Promise<TariffCandidateRecord[]> {
  if (
    !ports.rewriteQueryForTariff ||
    (candidates.length > 0 && (candidates[0]?.score ?? 0) >= REWRITE_SCORE_THRESHOLD)
  ) {
    return candidates;
  }

  const rewritten = await ports
    .rewriteQueryForTariff({
      description: item.description,
      countryCode,
    })
    .catch(() => null);
  if (!rewritten) return candidates;

  const headings = Array.from(
    new Set(rewritten.candidateHeadings4.map((h) => h.trim()).filter(Boolean)),
  ).slice(0, MAX_REWRITE_HEADINGS);
  const baseParts = [rewritten.saDescription, ...rewritten.saTerms]
    .map((s) => s.trim())
    .filter(Boolean);
  const rawQueries =
    headings.length > 0
      ? headings.map((heading) => [heading, ...baseParts].join(' '))
      : [baseParts.join(' ')];
  const queries = rawQueries.map((q) => q.trim()).filter(Boolean);
  if (queries.length === 0) return candidates;

  const batches = await Promise.all(
    queries.map((q) =>
      retrieveHybridCandidates(ports, countryCode, q).catch(() => [] as TariffCandidateRecord[]),
    ),
  );

  const rescuedByCode = new Map<string, TariffCandidateRecord>();
  for (const batch of batches) {
    for (const cand of batch) {
      const key = cand.hsCode.replace(/\D/g, '') || cand.hsCode;
      const prev = rescuedByCode.get(key);
      if (!prev || (cand.score ?? 0) > (prev.score ?? 0)) {
        rescuedByCode.set(key, cand);
      }
    }
  }
  if (rescuedByCode.size === 0) return candidates;

  const rescued = Array.from(rescuedByCode.values()).sort(
    (a, b) => (b.score ?? 0) - (a.score ?? 0),
  );
  return [
    ...rescued,
    ...candidates.filter((c) => !rescuedByCode.has(c.hsCode.replace(/\D/g, '') || c.hsCode)),
  ];
}

/** Runs Tier 2 RGI reasoning with 1 closed-world retry when the proposed code is not in NationalTariff. */
export async function runTier2WithVerification(params: {
  item: InvoiceItemInput;
  rgiCandidates: TariffCandidateRecord[];
  notes: LegalNoteRecord[];
  webContext?: string;
  ports: PipelinePorts;
  options: PipelineRunOptions;
}): Promise<{ rgi: RgiModelOutput; verified: TariffCandidateRecord | null; audit: TariffAuditResult }> {
  const { item, rgiCandidates, notes, webContext, ports, options } = params;

  const rawRgi = await ports.runRgiReasoning({
    item,
    candidates: rgiCandidates,
    notes,
    webContext,
    deepMode: Boolean(options.deepMode),
    countryCode: options.countryCode,
  });
  const rgi = applyInsufficientSpecGuard(item, rawRgi, rgiCandidates, webContext);

  options.onProgress?.({
    stage: 'verifying_tariff',
    label: 'Verificando código en Arancel Oficial y tributos',
    progressPct: 90,
  });
  const verified = await ports.verifyHsCode(options.countryCode, rgi.hsCode);
  const audit = auditTariffAgainstOfficialSchedule({ proposedHsCode: rgi.hsCode }, verified);

  if ((!verified || !audit.codeDigitsMatch) && rgiCandidates.length > 0) {
    const retryCandidates = rgiCandidates.slice(0, MAX_CANDIDATES_FOR_LLM);
    const allowedCodes = retryCandidates.map((c) => c.hsCode).join(', ');
    try {
      const retryRaw = await ports.runRgiReasoning({
        item,
        candidates: retryCandidates,
        notes,
        webContext,
        deepMode: Boolean(options.deepMode),
        countryCode: options.countryCode,
        correctionFeedback: `El código propuesto "${rgi.hsCode}" no existe en el arancel oficial vigente (${options.countryCode}). Selecciona hsCode estrictamente de esta lista verificada: [${allowedCodes}].`,
      });
      const retryRgi = applyInsufficientSpecGuard(item, retryRaw, rgiCandidates, webContext);
      const retryVerified = await ports.verifyHsCode(options.countryCode, retryRgi.hsCode);
      const retryAudit = auditTariffAgainstOfficialSchedule(
        { proposedHsCode: retryRgi.hsCode },
        retryVerified,
      );
      return { rgi: retryRgi, verified: retryVerified, audit: retryAudit };
    } catch {
      return { rgi, verified, audit };
    }
  }

  return { rgi, verified, audit };
}
