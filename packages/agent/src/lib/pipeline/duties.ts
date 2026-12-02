import type { DeterministicDuties } from '@tariffos/shared-types';
import { EngineDecimal, roundToPolicy, toNonNegativeDecimal, type EngineDecimalValue } from './duty-valuation.js';
import type { DutyEngineInput, DutyEngineResult } from './duty-types.js';
import { INCOTERM_RULES, resolvePreferentialTreatment } from './trade-preferences.js';
import { evaluateTradeRemedies } from './trade-remedies.js';
import type { TariffCandidateRecord } from './types.js';

export type { DutyEngineInput, DutyEngineResult } from './duty-types.js';
export { inferTradeParamsFromContext } from './trade-context.js';
export { calculateCustomsDuties } from './duty-engine.js';
export {
  assertTemporalValidity, computeCustomsValuation, EngineDecimal, isTemporallyValid, TemporalValidityError,
} from './duty-valuation.js';
export * from './duty-v2-types.js';

const ZERO = new EngineDecimal(0);
const ONE = new EngineDecimal(1);
const HUNDRED = new EngineDecimal(100);
const CURRENCY_DECIMALS = 2;
const RATE_DECIMALS = 4;
const MIN_EXCHANGE_RATE = new EngineDecimal('0.0001');

function roundMoney(value: EngineDecimalValue): number {
  return roundToPolicy(value, CURRENCY_DECIMALS, 'HALF_UP').toNumber();
}

function roundRate(value: EngineDecimalValue): number {
  return roundToPolicy(value, RATE_DECIMALS, 'HALF_UP').toNumber();
}

function pctOf(base: EngineDecimalValue, ratePct: EngineDecimalValue): EngineDecimalValue {
  return base.times(ratePct).dividedBy(HUNDRED);
}

/**
 * Pure deterministic customs duty calculator for single-line pipeline payloads
 * backed by exact `decimal.js` arithmetic (never delegated to an LLM).
 */
export function calculateDeterministicDuties(
  cifValue: number,
  tariff: Pick<
    TariffCandidateRecord,
    'adValoremRate' | 'baseAdValoremRate' | 'tariffExceptionCode' | 'ivaRate' | 'unit' | 'customsFeeRate' | 'isBK' | 'isBIT' | 'activeExemption'
  >,
): DeterministicDuties {
  const safeCif = toNonNegativeDecimal(cifValue);
  const arancelDec = roundToPolicy(pctOf(safeCif, toNonNegativeDecimal(tariff.adValoremRate)), CURRENCY_DECIMALS, 'HALF_UP');
  const customsFeeRateDec = typeof tariff.customsFeeRate === 'number' ? toNonNegativeDecimal(tariff.customsFeeRate) : undefined;
  const customsFeeDec = customsFeeRateDec !== undefined
    ? roundToPolicy(pctOf(safeCif, customsFeeRateDec), CURRENCY_DECIMALS, 'HALF_UP')
    : ZERO;

  const ivaBase = safeCif.plus(arancelDec).plus(customsFeeDec);
  const ivaDec = roundToPolicy(pctOf(ivaBase, toNonNegativeDecimal(tariff.ivaRate)), CURRENCY_DECIMALS, 'HALF_UP');
  const totalTaxesDec = roundToPolicy(arancelDec.plus(customsFeeDec).plus(ivaDec), CURRENCY_DECIMALS, 'HALF_UP');
  const landedCostDec = roundToPolicy(safeCif.plus(totalTaxesDec), CURRENCY_DECIMALS, 'HALF_UP');

  return {
    cif: roundMoney(safeCif),
    adValoremRate: tariff.adValoremRate,
    arancelAmount: arancelDec.toNumber(),
    ivaRate: tariff.ivaRate,
    ivaAmount: ivaDec.toNumber(),
    unit: tariff.unit,
    ...(customsFeeRateDec !== undefined
      ? {
          customsFeeRate: customsFeeRateDec.toNumber(),
          customsFeeAmount: customsFeeDec.toNumber(),
          totalTaxes: totalTaxesDec.toNumber(),
          landedCost: landedCostDec.toNumber(),
        }
      : {}),
    ...(typeof tariff.baseAdValoremRate === 'number'
      ? { baseAdValoremRate: tariff.baseAdValoremRate }
      : {}),
    ...(tariff.tariffExceptionCode ? { tariffExceptionCode: tariff.tariffExceptionCode } : {}),
    ...(typeof tariff.isBK === 'boolean' ? { isBK: tariff.isBK } : {}),
    ...(typeof tariff.isBIT === 'boolean' ? { isBK: tariff.isBK, isBIT: tariff.isBIT } : {}),
    ...(tariff.activeExemption ? { activeExemption: tariff.activeExemption } : {}),
  };
}

/**
 * Full deterministic customs valuation and duty calculator backed by `decimal.js`
 * supporting Incoterms (EXW/FOB/CFR/CIF/DDP), US CBP FOB valuation, preferential
 * trade agreements, antidumping remedies, customs fee waivers, and exemptions.
 */
export function calculateFullDuties(input: DutyEngineInput): DutyEngineResult {
  const rule = INCOTERM_RULES[input.incoterm];
  const invoiceDec = toNonNegativeDecimal(input.invoiceAmount);
  const isUsCbp = input.jurisdictionId === 'us-htsus';

  const addedOriginDec = rule.includesOriginCharges ? ZERO : toNonNegativeDecimal(input.originChargesAmount);
  const addedFreightDec = isUsCbp || rule.includesFreight ? ZERO : toNonNegativeDecimal(input.freightAmount);
  const addedInsuranceDec = isUsCbp || rule.includesInsurance ? ZERO : toNonNegativeDecimal(input.insuranceAmount);
  const customsValueDec = invoiceDec.plus(addedOriginDec).plus(addedFreightDec).plus(addedInsuranceDec);

  const valuationBasisLabel = isUsCbp
    ? 'Customs Value (FOB / Transaction Value CBP)'
    : `Valor en Aduana CIF (desde ${input.incoterm})`;

  const agreement = resolvePreferentialTreatment({
    jurisdictionId: input.jurisdictionId,
    originCode: input.originCode,
    hsCode: input.hsCode,
  });

  const baseAdValoremDec = toNonNegativeDecimal(input.baseAdValoremPercent);
  const rawDiscountDec = input.applyExemption
    ? HUNDRED
    : input.hasCertificateOfOrigin && agreement.hasAgreement
      ? toNonNegativeDecimal(input.preferentialDiscountOverridePercent ?? agreement.discountPercent)
      : ZERO;
  const effectiveDiscountDec = rawDiscountDec.greaterThan(HUNDRED) ? HUNDRED : rawDiscountDec;

  const effectiveAdValoremDec = input.applyExemption
    ? ZERO
    : roundToPolicy(
        baseAdValoremDec.times(ONE.minus(effectiveDiscountDec.dividedBy(HUNDRED))),
        RATE_DECIMALS,
        'HALF_UP',
      );

  const adValoremNmfDec = pctOf(customsValueDec, baseAdValoremDec);
  const adValoremDec = pctOf(customsValueDec, effectiveAdValoremDec);
  const savingsDiff = adValoremNmfDec.minus(adValoremDec);
  const preferentialSavingsDec = savingsDiff.greaterThan(ZERO) ? savingsDiff : ZERO;

  const remedies = evaluateTradeRemedies({
    jurisdictionId: input.jurisdictionId,
    originCode: input.originCode,
    hsCode: input.hsCode,
  });

  const effectiveAntidumpingDec = input.applyAntidumping
    ? toNonNegativeDecimal(input.antidumpingPercent)
    : ZERO;
  const antidumpingDec = pctOf(customsValueDec, effectiveAntidumpingDec);

  const mpfWaived = Boolean(isUsCbp && input.hasCertificateOfOrigin && agreement.waivesCustomsFee);
  const effectiveCustomsFeeDec = mpfWaived ? ZERO : toNonNegativeDecimal(input.customsFeePercent);
  const customsFeeDec = pctOf(customsValueDec, effectiveCustomsFeeDec);

  const effectiveVatDec = input.applyExemption ? ZERO : toNonNegativeDecimal(input.vatPercent);
  const vatBaseDec = customsValueDec.plus(adValoremDec).plus(antidumpingDec).plus(customsFeeDec);
  const vatDec = pctOf(vatBaseDec, effectiveVatDec);

  const totalTaxesDec = adValoremDec.plus(antidumpingDec).plus(customsFeeDec).plus(vatDec);
  const landedCostDec = customsValueDec.plus(totalTaxesDec);
  const burdenDec = customsValueDec.greaterThan(ZERO)
    ? totalTaxesDec.dividedBy(customsValueDec).times(HUNDRED)
    : ZERO;

  const rawFx = Number.isFinite(input.exchangeRate) && input.exchangeRate > 0 ? input.exchangeRate : 1;
  const fxDec = new EngineDecimal(rawFx).greaterThan(MIN_EXCHANGE_RATE)
    ? new EngineDecimal(rawFx)
    : MIN_EXCHANGE_RATE;

  return {
    incoterm: input.incoterm,
    invoiceAmount: invoiceDec.toNumber(),
    addedOriginCharges: addedOriginDec.toNumber(),
    addedFreight: addedFreightDec.toNumber(),
    addedInsurance: addedInsuranceDec.toNumber(),
    customsValue: customsValueDec.toNumber(),
    valuationBasisLabel,
    agreement,
    effectiveDiscountPercent: effectiveDiscountDec.toNumber(),
    baseAdValoremPercent: baseAdValoremDec.toNumber(),
    effectiveAdValoremPercent: roundRate(effectiveAdValoremDec),
    adValoremNmfAmount: adValoremNmfDec.toNumber(),
    adValoremAmount: adValoremDec.toNumber(),
    preferentialSavingsAmount: preferentialSavingsDec.toNumber(),
    effectiveAntidumpingPercent: effectiveAntidumpingDec.toNumber(),
    antidumpingAmount: antidumpingDec.toNumber(),
    effectiveCustomsFeePercent: effectiveCustomsFeeDec.toNumber(),
    customsFeeAmount: customsFeeDec.toNumber(),
    vatBase: vatBaseDec.toNumber(),
    effectiveVatPercent: effectiveVatDec.toNumber(),
    vatAmount: vatDec.toNumber(),
    totalTaxes: totalTaxesDec.toNumber(),
    landedCost: landedCostDec.toNumber(),
    effectiveTaxBurdenPercent: burdenDec.toNumber(),
    localCustomsValue: customsValueDec.times(fxDec).toNumber(),
    localTotalTaxes: totalTaxesDec.times(fxDec).toNumber(),
    localLandedCost: landedCostDec.times(fxDec).toNumber(),
    remedies,
  };
}
