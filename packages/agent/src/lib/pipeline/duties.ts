import type { DeterministicDuties } from '@tariffos/shared-types';
import {
  buildFullDutyV2Params,
  buildSingleLineV2Params,
  roundMoney,
  roundRate,
} from './duty-adapters.js';
import { calculateCustomsDuties } from './duty-engine.js';
import { EngineDecimal, toNonNegativeDecimal } from './duty-valuation.js';
import type { DutyEngineInput, DutyEngineResult } from './duty-types.js';
import { evaluateTradeRemedies } from './trade-remedies.js';
import type { TariffCandidateRecord } from './types.js';

export type { DutyEngineInput, DutyEngineResult } from './duty-types.js';
export { inferTradeParamsFromContext } from './trade-context.js';
export { calculateCustomsDuties } from './duty-engine.js';
export {
  assertTemporalValidity,
  computeCustomsValuation,
  EngineDecimal,
  isTemporallyValid,
  TemporalValidityError,
} from './duty-valuation.js';
export * from './duty-v2-types.js';

const ZERO = new EngineDecimal(0);
const HUNDRED = new EngineDecimal(100);

export function resolveVatStep<T extends { taxCode: string; amountInValuationCurrency: string; baseAmount?: string }>(
  steps: ReadonlyArray<T>,
): T | undefined {
  return steps.find((s) => s.taxCode === 'VAT') ?? steps.find((s) => s.taxCode === 'IVA');
}

function stepAmount(steps: ReadonlyArray<{ taxCode: string; amountInValuationCurrency: string }>, code: string): string {
  if (code === 'VAT') return resolveVatStep(steps)?.amountInValuationCurrency ?? '0';
  return steps.find((s) => s.taxCode === code)?.amountInValuationCurrency ?? '0';
}

function stepRate(steps: ReadonlyArray<{ taxCode: string; effectiveRate: string }>, code: string): string {
  return steps.find((s) => s.taxCode === code)?.effectiveRate ?? '0';
}

/**
 * Pure deterministic customs duty calculator for single-line pipeline payloads
 * backed by `calculateCustomsDuties` (v2 decimal.js engine + CurrencyPolicy rounding).
 */
export function calculateDeterministicDuties(
  cifValue: number,
  tariff: Pick<
    TariffCandidateRecord,
    'adValoremRate' | 'baseAdValoremRate' | 'tariffExceptionCode' | 'ivaRate' | 'unit' | 'customsFeeRate' | 'isBK' | 'isBIT' | 'activeExemption'
  >,
): DeterministicDuties {
  const { item, schedule } = buildSingleLineV2Params(cifValue, tariff);
  const v2 = calculateCustomsDuties(item, schedule);
  const hasFee = typeof tariff.customsFeeRate === 'number';

  return {
    cif: Number(v2.customsValue),
    adValoremRate: tariff.adValoremRate,
    arancelAmount: Number(stepAmount(v2.steps, 'AD_VALOREM')),
    ivaRate: tariff.ivaRate,
    ivaAmount: Number(stepAmount(v2.steps, 'VAT')),
    unit: tariff.unit,
    ...(hasFee
      ? {
          customsFeeRate: toNonNegativeDecimal(tariff.customsFeeRate).toNumber(),
          customsFeeAmount: Number(stepAmount(v2.steps, 'CUSTOMS_FEE')),
          totalTaxes: Number(v2.totalTaxes),
          landedCost: Number(v2.landedCost),
        }
      : {}),
    ...(typeof tariff.baseAdValoremRate === 'number'
      ? { baseAdValoremRate: tariff.baseAdValoremRate }
      : {}),
    ...(tariff.tariffExceptionCode ? { tariffExceptionCode: tariff.tariffExceptionCode } : {}),
    ...(typeof tariff.isBK === 'boolean' ? { isBK: tariff.isBK } : {}),
    ...(typeof tariff.isBIT === 'boolean' ? { isBK: tariff.isBK, isBIT: tariff.isBIT } : {}),
    ...(tariff.activeExemption ? { activeExemption: tariff.activeExemption } : {}),
    calculationSnapshot: v2,
  };
}

/**
 * Full deterministic customs valuation and duty calculator backed by `calculateCustomsDuties`
 * (v2 rule-driven tax pipeline with `CurrencyPolicy` HALF_UP rounding on every output).
 */
export function calculateFullDuties(input: DutyEngineInput): DutyEngineResult {
  const ctx = buildFullDutyV2Params(input);
  const v2 = calculateCustomsDuties(ctx.item, ctx.schedule, ctx.fxSnapshot);

  const customsDec = new EngineDecimal(v2.customsValue);
  const baseAdDec = toNonNegativeDecimal(input.baseAdValoremPercent);
  const nmfRounded = roundMoney(customsDec.times(baseAdDec).dividedBy(HUNDRED));
  const adValoremAmount = Number(stepAmount(v2.steps, 'AD_VALOREM'));
  const savingsDec = new EngineDecimal(nmfRounded).minus(adValoremAmount);
  const totalTaxesDec = new EngineDecimal(v2.totalTaxes);
  const burdenPct = customsDec.greaterThan(ZERO)
    ? roundMoney(totalTaxesDec.dividedBy(customsDec).times(HUNDRED))
    : 0;
  const vatStep = resolveVatStep(v2.steps);

  return {
    incoterm: input.incoterm,
    invoiceAmount: Number(v2.invoiceAmount),
    addedOriginCharges: Number(v2.addedOriginFreight),
    addedFreight: Number(v2.addedInternationalFreight),
    addedInsurance: Number(v2.addedInsurance),
    customsValue: Number(v2.customsValue),
    valuationBasisLabel: ctx.isUsCbp
      ? 'Customs Value (FOB / Transaction Value CBP)'
      : `Valor en Aduana CIF (desde ${input.incoterm})`,
    agreement: ctx.agreement,
    effectiveDiscountPercent: ctx.effectiveDiscountDec.toNumber(),
    baseAdValoremPercent: baseAdDec.toNumber(),
    effectiveAdValoremPercent: roundRate(new EngineDecimal(stepRate(v2.steps, 'AD_VALOREM'))),
    adValoremNmfAmount: nmfRounded,
    adValoremAmount,
    preferentialSavingsAmount: savingsDec.greaterThan(ZERO) ? roundMoney(savingsDec) : 0,
    effectiveAntidumpingPercent: ctx.effectiveAntidumpingDec.toNumber(),
    antidumpingAmount: Number(stepAmount(v2.steps, 'ANTIDUMPING')),
    effectiveCustomsFeePercent: ctx.effectiveCustomsFeeDec.toNumber(),
    customsFeeAmount: Number(stepAmount(v2.steps, 'CUSTOMS_FEE')),
    vatBase: Number(vatStep?.baseAmount ?? v2.customsValue),
    effectiveVatPercent: ctx.effectiveVatDec.toNumber(),
    vatAmount: Number(stepAmount(v2.steps, 'VAT')),
    totalTaxes: Number(v2.totalTaxes),
    landedCost: Number(v2.landedCost),
    effectiveTaxBurdenPercent: burdenPct,
    localCustomsValue: Number(v2.settlementCustomsValue),
    localTotalTaxes: Number(v2.settlementTotalTaxes),
    localLandedCost: Number(v2.settlementLandedCost),
    remedies: evaluateTradeRemedies({
      jurisdictionId: input.jurisdictionId,
      originCode: input.originCode,
      hsCode: input.hsCode,
    }),
    calculationSnapshot: v2,
  };
}
