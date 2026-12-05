import {
  formatHsCode,
  type A2UIPermitItem,
  type ClassificationLinePayload,
  type FiscalOptimizationProposal,
} from '@tariffos/shared-types';
import { calculateDeterministicDuties } from './duties.js';
import { buildMerceologicalSheet } from './merceological-hitl.js';
import { filterExemptPermitFlags } from './orchestrator-enrichment.js';
import {
  UNVERIFIED_CONFIDENCE_CAP,
  appendAuditUnresolved,
  filterAlternativesToVerifiedPool,
  mergeTariffFlags,
} from './orchestrator-helpers.js';
import type { TariffAuditResult } from './tariff-validator.js';
import type { InvoiceItemInput, RgiModelOutput, TariffCandidateRecord } from './types.js';

/** Assembles the final Tier 2 payload, applying unverified caps, flags, and duty calculations. */
export function buildTier2Payload(params: {
  item: InvoiceItemInput;
  rgi: RgiModelOutput;
  verified: TariffCandidateRecord | null;
  audit: TariffAuditResult;
  rgiCandidates: TariffCandidateRecord[];
  countryCode: string;
  webContext?: string;
  ntmRequirements?: A2UIPermitItem[];
  fiscalProposals?: FiscalOptimizationProposal[];
}): ClassificationLinePayload {
  const { item, rgi, verified, audit, rgiCandidates, countryCode, webContext, ntmRequirements, fiscalProposals } =
    params;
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
    countryCode,
    originCountry: item.originCountry,
  });
  const flags = filterExemptPermitFlags(
    isVerified
      ? baseFlags
      : [
          ...baseFlags,
          {
            type: 'warn' as const,
            title: 'Código no verificado en Arancel Oficial',
            text: `El código ${formattedHsCode} no fue encontrado en la tabla oficial vigente (${countryCode}). Requiere selección manual antes de declarar.`,
          },
        ],
    ntmRequirements,
  );
  return {
    lineId: item.lineId,
    product: item.description,
    hsCode: formattedHsCode,
    officialDescription: fallbackRecord.description,
    originCountry: item.originCountry,
    confidenceLevel: isVerified ? rgi.confidenceLevel : 'Bajo',
    confidencePct: isVerified ? rgi.confidencePct : Math.min(rgi.confidencePct, UNVERIFIED_CONFIDENCE_CAP),
    confidenceReason: rgi.confidenceReason,
    rgiSteps: rgi.rgiSteps,
    alternatives: filterAlternativesToVerifiedPool(rgi.alternatives, rgiCandidates).map((alt) => ({
      ...alt,
      code: formatHsCode(alt.code),
    })),
    rejected: rgi.rejected.map((rej) => ({ ...rej, code: formatHsCode(rej.code) })),
    flags,
    unresolved: appendAuditUnresolved(rgi.unresolved, formattedHsCode, audit),
    duties: calculateDeterministicDuties(item.cifValue, fallbackRecord),
    tierUsed: 'tier2_rgi',
    verifiedAgainstDb: isVerified,
    modelUsed: rgi.modelUsed,
    merceologicalSheet: buildMerceologicalSheet({
      description: item.description,
      ...(rgi.merceologicalAttributes ? { attributesOverride: rgi.merceologicalAttributes } : {}),
      webSearchTriggered: Boolean(webContext),
    }),
    ...(rgi.tokenUsage ? { tokenUsage: rgi.tokenUsage } : {}),
    ...(ntmRequirements?.length ? { ntmRequirements } : {}),
    ...(fiscalProposals?.length ? { fiscalProposals } : {}),
  };
}
