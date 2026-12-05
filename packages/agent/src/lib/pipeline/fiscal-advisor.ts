import type { ActiveExemption, FiscalOptimizationProposal } from '@tariffos/shared-types';
import { digits } from '../util/code.js';
import { EngineDecimal } from './duty-valuation.js';
import { resolvePreferentialTreatment } from './trade-preferences.js';

export interface FiscalProposalEnrichment {
  id: string;
  rationale?: string;
  requiredDocument?: string;
}

export interface FiscalAdvisorLlmInput {
  hsCode: string;
  productDescription: string;
  originCountry: string;
  countryCode: string;
  proposals: FiscalOptimizationProposal[];
}

export type FiscalAdvisorPort = (
  input: FiscalAdvisorLlmInput,
) => Promise<FiscalProposalEnrichment[]>;

export interface EvaluateFiscalProposalsInput {
  hsCode: string;
  productDescription: string;
  originCountry: string;
  countryCode: string;
  adValoremRate: number;
  ivaRate: number;
  isBK?: boolean;
  isBIT?: boolean;
  activeExemption?: ActiveExemption;
  advise?: FiscalAdvisorPort;
}

function mapCountryToJurisdictionId(countryCode: string): string {
  const normalized = countryCode.trim().toUpperCase();
  if (normalized === 'VE') return 've-seniat';
  if (normalized === 'US') return 'us-htsus';
  if (normalized === 'CO') return 'co-dian';
  if (normalized === 'MX') return 'mx-tigie';
  if (normalized === 'CL') return 'cl-aduana';
  return normalized.toLowerCase();
}

function computeDiscountedRate(baseRate: number, discountPercent: number): number {
  const base = new EngineDecimal(baseRate);
  const factor = new EngineDecimal(100).minus(discountPercent).div(100);
  return Number(base.mul(factor).toDecimalPlaces(2).toString());
}

/**
 * Post-classification specialist that surfaces preferential trade agreements,
 * exemption decrees, and BK/BIT benefits as HITL proposals without altering the HS code.
 */
export async function evaluateFiscalProposals(
  input: EvaluateFiscalProposalsInput,
): Promise<FiscalOptimizationProposal[]> {
  const hsDigits = digits(input.hsCode);
  const country = input.countryCode.trim().toUpperCase();
  const origin = input.originCountry.trim().toUpperCase();
  const proposals: FiscalOptimizationProposal[] = [];

  const agreement = resolvePreferentialTreatment({
    jurisdictionId: mapCountryToJurisdictionId(country),
    originCode: origin,
    hsCode: input.hsCode,
  });

  if (agreement.hasAgreement && agreement.discountPercent > 0) {
    proposals.push({
      id: `agreement-${country.toLowerCase()}-${origin}-${hsDigits}`,
      kind: 'trade_agreement',
      title: `Convenio preferencial: ${agreement.agreementName}`,
      referenceCode: agreement.agreementName,
      discountPercent: agreement.discountPercent,
      potentialAdValoremPercent: computeDiscountedRate(
        input.adValoremRate,
        agreement.discountPercent,
      ),
      requiredDocument: agreement.certificateRequired,
      rationale: agreement.note,
      status: 'pending_broker_approval',
    });
  }

  if (input.activeExemption) {
    const ex = input.activeExemption;
    const doc = ex.requiredPermitCode
      ? `Tramitar ${ex.requiredPermitCode} y oficio de exoneración (${ex.decreeRef})`
      : `Oficio / Solicitud de exoneración bajo ${ex.decreeRef}`;
    proposals.push({
      id: `exemption-${ex.programCode}-${hsDigits}`,
      kind: 'exemption_decree',
      title: ex.title,
      referenceCode: ex.decreeRef,
      ...(typeof ex.exemptAdValoremPct === 'number'
        ? { potentialAdValoremPercent: computeDiscountedRate(input.adValoremRate, ex.exemptAdValoremPct) }
        : {}),
      ...(typeof ex.exemptVatPct === 'number'
        ? { potentialVatPercent: computeDiscountedRate(input.ivaRate, ex.exemptVatPct) }
        : {}),
      requiredDocument: doc,
      rationale:
        ex.conditionsSummary ??
        `Beneficio arancelario vigente${ex.validToDate ? ` hasta ${ex.validToDate}` : ''}. Sujeto a aprobación del despachante.`,
      status: 'pending_broker_approval',
    });
  } else if (input.isBK || input.isBIT) {
    const code = input.isBK && input.isBIT ? 'BK / BIT' : input.isBK ? 'BK' : 'BIT';
    proposals.push({
      id: `bkbit-${code.replace(/[^A-Z]/g, '')}-${hsDigits}`,
      kind: 'bk_bit_benefit',
      title: `Posible régimen ${code} (Bienes de Capital / Informática y Telecomunicaciones)`,
      referenceCode: code,
      requiredDocument: `Declaración de destino industrial/productivo y verificación de decreto ${code} vigente`,
      rationale:
        'La subpartida está marcada como BK/BIT en el Arancel. Validar si aplica desgravación según destino económico antes de liquidar.',
      status: 'pending_broker_approval',
    });
  }

  if (proposals.length === 0 || !input.advise) return proposals;

  try {
    const enrichments = await input.advise({
      hsCode: input.hsCode,
      productDescription: input.productDescription,
      originCountry: input.originCountry,
      countryCode: input.countryCode,
      proposals,
    });
    const byId = new Map(enrichments.map((e) => [e.id, e]));
    return proposals.map((p) => {
      const patch = byId.get(p.id);
      if (!patch) return p;
      return {
        ...p,
        ...(patch.rationale ? { rationale: patch.rationale } : {}),
        ...(patch.requiredDocument ? { requiredDocument: patch.requiredDocument } : {}),
      };
    });
  } catch {
    return proposals;
  }
}
