import { Decimal } from 'decimal.js';
import type {
  CommercialItemValuationInput,
  CurrencyPolicy,
  DutyIncoterm,
  IsoDateStr,
  JurisdictionScheduleSnapshot,
  RoundingMode,
} from './duty-v2-types.js';

/** Isolated high-precision Decimal constructor (34 significant digits, IEEE 754-2008 decimal128). */
export const EngineDecimal = Decimal.clone({ precision: 34 });
export type EngineDecimalValue = InstanceType<typeof EngineDecimal>;

const HUNDRED = new EngineDecimal(100);
const ZERO = new EngineDecimal(0);

export class TemporalValidityError extends Error {
  constructor(
    public readonly contextLabel: string,
    public readonly calculationDate: string,
    public readonly effectiveFrom: string,
    public readonly effectiveTo?: string,
  ) {
    const windowStr = effectiveTo ? `[${effectiveFrom} .. ${effectiveTo}]` : `[${effectiveFrom} .. ∞)`;
    super(
      `[DutyEngine] ${contextLabel} is not valid on calculationDate=${calculationDate} (valid window: ${windowStr}).`,
    );
    this.name = 'TemporalValidityError';
  }
}

function toUtcDateDayKey(isoDate: string): string {
  return isoDate.slice(0, 10);
}

/** Non-throwing temporal validity predicate using calendar-day ISO comparison. */
export function isTemporallyValid(
  calculationDate: IsoDateStr,
  effectiveFrom: IsoDateStr,
  effectiveTo?: IsoDateStr,
): boolean {
  const calc = toUtcDateDayKey(calculationDate);
  const from = toUtcDateDayKey(effectiveFrom);
  if (calc < from) return false;
  if (effectiveTo && calc > toUtcDateDayKey(effectiveTo)) return false;
  return true;
}

/** Asserts that `calculationDate` falls inside `[effectiveFrom, effectiveTo]`. */
export function assertTemporalValidity(
  calculationDate: IsoDateStr,
  effectiveFrom: IsoDateStr,
  effectiveTo: IsoDateStr | undefined,
  contextLabel: string,
): void {
  if (!isTemporallyValid(calculationDate, effectiveFrom, effectiveTo)) {
    throw new TemporalValidityError(contextLabel, calculationDate, effectiveFrom, effectiveTo);
  }
}

export function mapRoundingMode(mode: RoundingMode): Decimal.Rounding {
  switch (mode) {
    case 'HALF_UP':
      return Decimal.ROUND_HALF_UP;
    case 'HALF_EVEN':
      return Decimal.ROUND_HALF_EVEN;
    case 'DOWN':
      return Decimal.ROUND_DOWN;
    case 'UP':
      return Decimal.ROUND_UP;
  }
}

export function roundToPolicy(
  value: EngineDecimalValue,
  decimals: number,
  mode: RoundingMode,
): EngineDecimalValue {
  return value.toDecimalPlaces(decimals, mapRoundingMode(mode));
}

export function formatByPolicy(value: EngineDecimalValue, policy: CurrencyPolicy): string {
  return roundToPolicy(value, policy.minorUnits, policy.roundingMode).toFixed(policy.minorUnits);
}

export function toNonNegativeDecimal(raw?: string | number): EngineDecimalValue {
  if (raw === undefined || raw === null) return ZERO;
  const parsed = new EngineDecimal(raw);
  return parsed.isFinite() && parsed.greaterThan(ZERO) ? parsed : ZERO;
}

interface IncotermInclusionFlags {
  includesOriginFreight: boolean;
  includesInternationalFreight: boolean;
  includesInsurance: boolean;
}

const INCOTERM_FLAGS: Record<DutyIncoterm, IncotermInclusionFlags> = {
  EXW: { includesOriginFreight: false, includesInternationalFreight: false, includesInsurance: false },
  FCA: { includesOriginFreight: true, includesInternationalFreight: false, includesInsurance: false },
  FOB: { includesOriginFreight: true, includesInternationalFreight: false, includesInsurance: false },
  CFR: { includesOriginFreight: true, includesInternationalFreight: true, includesInsurance: false },
  CPT: { includesOriginFreight: true, includesInternationalFreight: true, includesInsurance: false },
  CIF: { includesOriginFreight: true, includesInternationalFreight: true, includesInsurance: true },
  CIP: { includesOriginFreight: true, includesInternationalFreight: true, includesInsurance: true },
  DAP: { includesOriginFreight: true, includesInternationalFreight: true, includesInsurance: true },
  DDP: { includesOriginFreight: true, includesInternationalFreight: true, includesInsurance: true },
};

export interface CustomsValuationBreakdown {
  invoiceAmount: EngineDecimalValue;
  addedOriginFreight: EngineDecimalValue;
  addedInternationalFreight: EngineDecimalValue;
  addedInsurance: EngineDecimalValue;
  wtoAdditions: EngineDecimalValue;
  wtoDeductions: EngineDecimalValue;
  customsValue: EngineDecimalValue;
}

/**
 * Normalizes any commercial Incoterm toward the jurisdiction's valuation basis
 * (`CIF` or `FOB`) and applies WTO Art. 8 additions/deductions in exact decimal math.
 */
export function computeCustomsValuation(
  item: CommercialItemValuationInput,
  schedule: JurisdictionScheduleSnapshot,
): CustomsValuationBreakdown {
  const flags = INCOTERM_FLAGS[item.incoterm];
  const isFobBasis = schedule.valuationBasis === 'FOB';

  const invoiceAmount = toNonNegativeDecimal(item.invoiceAmount);
  const addedOriginFreight = flags.includesOriginFreight
    ? ZERO
    : toNonNegativeDecimal(item.originInlandFreight);
  const addedInternationalFreight =
    isFobBasis || flags.includesInternationalFreight
      ? ZERO
      : toNonNegativeDecimal(item.internationalFreight);

  const preInsuranceBase = invoiceAmount.plus(addedOriginFreight).plus(addedInternationalFreight);

  let addedInsurance = ZERO;
  if (!isFobBasis && !flags.includesInsurance) {
    if (item.insuranceAmount !== undefined) {
      addedInsurance = toNonNegativeDecimal(item.insuranceAmount);
    } else if (schedule.statutoryInsuranceRatePct !== undefined) {
      const rate = toNonNegativeDecimal(schedule.statutoryInsuranceRatePct);
      addedInsurance = preInsuranceBase.times(rate).dividedBy(HUNDRED);
    }
  }

  const wtoAdditions = toNonNegativeDecimal(item.wtoAdditions);
  const wtoDeductions = toNonNegativeDecimal(item.wtoDeductions);
  const rawCustomsValue = preInsuranceBase
    .plus(addedInsurance)
    .plus(wtoAdditions)
    .minus(wtoDeductions);

  return {
    invoiceAmount,
    addedOriginFreight,
    addedInternationalFreight,
    addedInsurance,
    wtoAdditions,
    wtoDeductions,
    customsValue: rawCustomsValue.greaterThan(ZERO) ? rawCustomsValue : ZERO,
  };
}
