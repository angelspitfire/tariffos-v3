import {
  CommercialItemValuationInputSchema, ExchangeRateSnapshotSchema, JurisdictionScheduleSnapshotSchema,
  type AppliedPreferenceOrExemption, type CommercialItemValuationInput, type DutyCalculationResult,
  type ExchangeRateSnapshot, type JurisdictionScheduleSnapshot, type TaxComponentRule, type TaxStepTrace,
} from './duty-v2-types.js';
import {
  assertTemporalValidity, computeCustomsValuation, EngineDecimal, formatByPolicy,
  isTemporallyValid, roundToPolicy, toNonNegativeDecimal, type EngineDecimalValue,
} from './duty-valuation.js';

const ZERO = new EngineDecimal(0);
const ONE = new EngineDecimal(1);
const HUNDRED = new EngineDecimal(100);

function resolveTaxPreferences(
  taxCode: string,
  calculationDate: string,
  preferences: AppliedPreferenceOrExemption[],
): { reductionPct: EngineDecimalValue; appliedRefs: string[] } {
  let totalReduction = ZERO;
  const appliedRefs: string[] = [];

  for (const pref of preferences) {
    if (pref.targetTaxCode !== taxCode) continue;
    if (!isTemporallyValid(calculationDate, pref.effectiveFrom, pref.effectiveTo)) continue;
    const pct = toNonNegativeDecimal(pref.reductionPct);
    if (pct.greaterThan(ZERO)) {
      totalReduction = totalReduction.plus(pct);
      appliedRefs.push(pref.authorityRef);
    }
  }

  const cappedReduction = totalReduction.greaterThan(HUNDRED) ? HUNDRED : totalReduction;
  return { reductionPct: cappedReduction, appliedRefs };
}

function resolveBaseAmount(
  rule: TaxComponentRule,
  customsValue: EngineDecimalValue,
  accumulatedBase: EngineDecimalValue,
  physicalQuantities?: Record<string, string>,
): EngineDecimalValue {
  if (rule.baseSelector === 'CUSTOMS_VALUE') return customsValue;
  if (rule.baseSelector === 'ACCUMULATED') return accumulatedBase;
  const rawQty = rule.unitKey ? physicalQuantities?.[rule.unitKey] : undefined;
  return toNonNegativeDecimal(rawQty);
}

function applyTaxCaps(
  amount: EngineDecimalValue,
  rule: TaxComponentRule,
): EngineDecimalValue {
  let capped = amount;
  if (rule.minCapInValuationCurrency !== undefined) {
    const minCap = toNonNegativeDecimal(rule.minCapInValuationCurrency);
    if (capped.lessThan(minCap)) capped = minCap;
  }
  if (rule.maxCapInValuationCurrency !== undefined) {
    const maxCap = toNonNegativeDecimal(rule.maxCapInValuationCurrency);
    if (capped.greaterThan(maxCap)) capped = maxCap;
  }
  return capped;
}

function resolveFxRate(
  schedule: JurisdictionScheduleSnapshot,
  calculationDate: string,
  fxSnapshot?: ExchangeRateSnapshot,
): { rate: EngineDecimalValue; applied: ExchangeRateSnapshot | null } {
  if (schedule.valuationCurrency.code === schedule.settlementCurrency.code && !fxSnapshot) {
    return { rate: ONE, applied: null };
  }
  if (!fxSnapshot) {
    return { rate: ONE, applied: null };
  }
  const parsedFx = ExchangeRateSnapshotSchema.parse(fxSnapshot);
  assertTemporalValidity(
    calculationDate,
    parsedFx.effectiveFrom,
    parsedFx.effectiveTo,
    `exchangeRate(${parsedFx.sourceAuthority} ${parsedFx.fromCurrency}/${parsedFx.toCurrency})`,
  );
  const fxRate = toNonNegativeDecimal(parsedFx.rate);
  if (fxRate.lessThanOrEqualTo(ZERO)) {
    throw new Error('[DutyEngine] Exchange rate must be strictly positive.');
  }
  return { rate: fxRate, applied: parsedFx };
}

/**
 * Pure, jurisdiction-agnostic, decimal.js-backed customs duty pipeline.
 * Produces an immutable `DutyCalculationResult` suitable for persisting as
 * `calculationSnapshot` on `FilingLine` / `DecisionArtifact`.
 */
export function calculateCustomsDuties(
  rawItem: CommercialItemValuationInput,
  rawSchedule: JurisdictionScheduleSnapshot,
  rawFxSnapshot?: ExchangeRateSnapshot,
): DutyCalculationResult {
  const item = CommercialItemValuationInputSchema.parse(rawItem);
  const schedule = JurisdictionScheduleSnapshotSchema.parse(rawSchedule);

  assertTemporalValidity(item.calculationDate, schedule.effectiveFrom, schedule.effectiveTo, `schedule(${schedule.scheduleVersionId})`);
  const { rate: fxRate, applied: fxApplied } = resolveFxRate(schedule, item.calculationDate, rawFxSnapshot);

  const val = computeCustomsValuation(item, schedule);
  const valPolicy = schedule.valuationCurrency;
  const setPolicy = schedule.settlementCurrency;

  const sortedRules = [...schedule.taxes].sort((a, b) => a.sequence - b.sequence);
  let accumulatedTaxes = ZERO;
  const steps: TaxStepTrace[] = [];

  for (const rule of sortedRules) {
    const baseAmount = resolveBaseAmount(
      rule,
      val.customsValue,
      val.customsValue.plus(accumulatedTaxes),
      item.physicalQuantities,
    );
    const nominalRate = toNonNegativeDecimal(rule.rate);
    const { reductionPct, appliedRefs } = resolveTaxPreferences(
      rule.taxCode,
      item.calculationDate,
      schedule.preferences,
    );
    const effectiveRate = nominalRate.times(ONE.minus(reductionPct.dividedBy(HUNDRED)));

    let rawAmount: EngineDecimalValue;
    if (rule.formula === 'AD_VALOREM') {
      rawAmount = baseAmount.times(effectiveRate).dividedBy(HUNDRED);
    } else if (rule.formula === 'SPECIFIC') {
      rawAmount = baseAmount.times(effectiveRate);
    } else {
      rawAmount = effectiveRate;
    }

    const cappedAmount = applyTaxCaps(rawAmount, rule);
    const stepRounded = roundToPolicy(cappedAmount, valPolicy.minorUnits, valPolicy.roundingMode);
    accumulatedTaxes = accumulatedTaxes.plus(stepRounded);

    steps.push({
      taxCode: rule.taxCode,
      label: rule.label,
      sequence: rule.sequence,
      formula: rule.formula,
      baseSelector: rule.baseSelector,
      baseAmount: formatByPolicy(baseAmount, valPolicy),
      nominalRate: nominalRate.toFixed(),
      reductionPct: reductionPct.toFixed(),
      effectiveRate: roundToPolicy(effectiveRate, valPolicy.stepPrecision, valPolicy.roundingMode).toFixed(),
      appliedPreferences: appliedRefs,
      rawAmount: roundToPolicy(rawAmount, valPolicy.stepPrecision, valPolicy.roundingMode).toFixed(),
      cappedAmount: roundToPolicy(cappedAmount, valPolicy.stepPrecision, valPolicy.roundingMode).toFixed(),
      amountInValuationCurrency: formatByPolicy(stepRounded, valPolicy),
      amountInSettlementCurrency: formatByPolicy(stepRounded.times(fxRate), setPolicy),
    });
  }

  const customsRounded = roundToPolicy(val.customsValue, valPolicy.minorUnits, valPolicy.roundingMode);
  const landedCost = customsRounded.plus(accumulatedTaxes);

  return Object.freeze({
    engineVersion: '2.0' as const,
    calculationDate: item.calculationDate,
    jurisdictionCode: schedule.jurisdictionCode,
    scheduleVersionId: schedule.scheduleVersionId,
    tariffCode: schedule.tariffCode,
    valuationBasis: schedule.valuationBasis,
    incoterm: item.incoterm,
    valuationCurrency: valPolicy.code,
    settlementCurrency: setPolicy.code,
    invoiceAmount: formatByPolicy(val.invoiceAmount, valPolicy),
    addedOriginFreight: formatByPolicy(val.addedOriginFreight, valPolicy),
    addedInternationalFreight: formatByPolicy(val.addedInternationalFreight, valPolicy),
    addedInsurance: formatByPolicy(val.addedInsurance, valPolicy),
    wtoAdditions: formatByPolicy(val.wtoAdditions, valPolicy),
    wtoDeductions: formatByPolicy(val.wtoDeductions, valPolicy),
    customsValue: formatByPolicy(customsRounded, valPolicy),
    totalTaxes: formatByPolicy(accumulatedTaxes, valPolicy),
    landedCost: formatByPolicy(landedCost, valPolicy),
    settlementCustomsValue: formatByPolicy(customsRounded.times(fxRate), setPolicy),
    settlementTotalTaxes: formatByPolicy(accumulatedTaxes.times(fxRate), setPolicy),
    settlementLandedCost: formatByPolicy(landedCost.times(fxRate), setPolicy),
    fxApplied,
    steps,
  });
}
