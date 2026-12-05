import type { A2UIPermitItem, ClassificationLinePayload, ComplianceFlag } from '@tariffos/shared-types';
import { evaluateFiscalProposals } from './fiscal-advisor.js';
import { evaluateNtmRequirements } from './ntm-engine.js';
import { parseStructuredPermit } from './permit-parser.js';
import type { ItemPreTriageResult } from './pre-gate.js';
import type { InvoiceItemInput, PipelinePorts, TariffCandidateRecord } from './types.js';

/**
 * Suppresses `OGA Permit:` warning flags when the NTM specialist determined
 * that the corresponding permit code is `conditional_exempt` (`mandatory: false`).
 */
export function filterExemptPermitFlags(
  flags: ComplianceFlag[],
  ntmRequirements?: A2UIPermitItem[],
): ComplianceFlag[] {
  if (!ntmRequirements || ntmRequirements.length === 0) return flags;
  const exemptCodes = new Set(
    ntmRequirements
      .filter((p) => p.applicability === 'conditional_exempt')
      .map((p) => p.code.trim().toUpperCase()),
  );
  if (exemptCodes.size === 0) return flags;

  return flags.filter((flag) => {
    const match = flag.title.match(/^OGA Permit:\s*(.+)/i);
    if (!match?.[1]) return true;
    const parsed = parseStructuredPermit(match[1], flag.title);
    return !exemptCodes.has(parsed.code.trim().toUpperCase());
  });
}

/**
 * Shared post-classification enrichment for all verified lines (Tier 0, Tier 1, Tier 2):
 * runs hybrid NTM permit evaluation and post-classification fiscal HITL proposals.
 */
export async function enrichVerifiedLine(params: {
  payload: ClassificationLinePayload;
  item: InvoiceItemInput;
  verified: TariffCandidateRecord | null;
  preGate: ItemPreTriageResult;
  ports: PipelinePorts;
  countryCode: string;
}): Promise<ClassificationLinePayload> {
  const { payload, item, verified, preGate, ports, countryCode } = params;
  const [ntmRequirements, fiscalProposals] = await Promise.all([
    evaluateNtmRequirements({
      hsCode: verified?.hsCode ?? payload.hsCode,
      productDescription: item.description,
      originCountry: item.originCountry,
      countryCode,
      rawPermits: verified?.permits ?? [],
      legalRegimeNote: verified?.legalRegime,
      prohibited: verified?.prohibited,
      ogaHint: preGate.likelyOgaDomain
        ? { domain: preGate.likelyOgaDomain, confidence: preGate.ogaConfidence }
        : undefined,
      disambiguate: ports.evaluateNtmPermits,
    }),
    verified
      ? evaluateFiscalProposals({
          hsCode: verified.hsCode,
          productDescription: item.description,
          originCountry: item.originCountry,
          countryCode,
          adValoremRate: verified.adValoremRate,
          ivaRate: verified.ivaRate,
          isBK: verified.isBK,
          isBIT: verified.isBIT,
          activeExemption: verified.activeExemption,
          advise: ports.adviseFiscal,
        })
      : Promise.resolve([]),
  ]);

  return {
    ...payload,
    flags: filterExemptPermitFlags(payload.flags, ntmRequirements),
    ...(ntmRequirements.length > 0 ? { ntmRequirements } : {}),
    ...(fiscalProposals.length > 0 ? { fiscalProposals } : {}),
  };
}
