import { EngineDecimal, roundToPolicy, toNonNegativeDecimal, type EngineDecimalValue } from './duty-valuation.js';
import type {
  AppliedPreferenceOrExemption, CommercialItemValuationInput, CurrencyPolicy,
  ExchangeRateSnapshot, JurisdictionScheduleSnapshot, TaxComponentRule,
} from './duty-v2-types.js';
import type { DutyEngineInput } from './duty-types.js';
import { resolvePreferentialTreatment, type PreferentialAgreementResult } from './trade-preferences.js';
import type { TariffCandidateRecord } from './types.js';

const DEFAULT_DATE = '2026-01-01';
const HUNDRED = new EngineDecimal(100);
const ZERO = new EngineDecimal(0);
const MIN_EXCHANGE_RATE = new EngineDecimal('0.0001');
const CURRENCY_DECIMALS = 2;
const RATE_DECIMALS = 4;

const USD_POLICY: CurrencyPolicy = { code: 'USD', minorUnits: CURRENCY_DECIMALS, stepPrecision: 6, roundingMode: 'HALF_UP' };

export function roundMoney(value: EngineDecimalValue): number {
  return roundToPolicy(value, CURRENCY_DECIMALS, 'HALF_UP').toNumber();
}

export function roundRate(value: EngineDecimalValue): number {
  return roundToPolicy(value, RATE_DECIMALS, 'HALF_UP').toNumber();
}

const toSafeDecimalStr = (raw: number): string => toNonNegativeDecimal(raw).toFixed();

function taxRule(
  taxCode: string,
  label: string,
  sequence: number,
  baseSelector: TaxComponentRule['baseSelector'],
  rate: string,
): TaxComponentRule {
  return { taxCode, label, sequence, baseSelector, formula: 'AD_VALOREM', rate };
}

export function buildSingleLineV2Params(
  cifValue: number,
  tariff: Pick<TariffCandidateRecord, 'adValoremRate' | 'ivaRate' | 'customsFeeRate'>,
): { item: CommercialItemValuationInput; schedule: JurisdictionScheduleSnapshot } {
  const taxes: TaxComponentRule[] = [
    taxRule('AD_VALOREM', 'Ad Valorem', 1, 'CUSTOMS_VALUE', toSafeDecimalStr(tariff.adValoremRate)),
  ];
  if (typeof tariff.customsFeeRate === 'number') {
    taxes.push(taxRule('CUSTOMS_FEE', 'Tasa Aduanera', 2, 'CUSTOMS_VALUE', toSafeDecimalStr(tariff.customsFeeRate)));
  }
  taxes.push(taxRule('VAT', 'IVA', 3, 'ACCUMULATED', toSafeDecimalStr(tariff.ivaRate)));

  return {
    item: { calculationDate: DEFAULT_DATE, incoterm: 'CIF', invoiceAmount: toSafeDecimalStr(cifValue) },
    schedule: {
      jurisdictionCode: 'DEFAULT',
      scheduleVersionId: 'inline-line-v2',
      tariffCode: '0000.00.00.00',
      effectiveFrom: DEFAULT_DATE,
      valuationBasis: 'CIF',
      valuationCurrency: USD_POLICY,
      settlementCurrency: USD_POLICY,
      taxes,
      preferences: [],
    },
  };
}

export function buildFullDutyV2Params(input: DutyEngineInput): {
  item: CommercialItemValuationInput;
  schedule: JurisdictionScheduleSnapshot;
  fxSnapshot: ExchangeRateSnapshot;
  agreement: PreferentialAgreementResult;
  effectiveDiscountDec: EngineDecimalValue;
  effectiveAntidumpingDec: EngineDecimalValue;
  effectiveCustomsFeeDec: EngineDecimalValue;
  effectiveVatDec: EngineDecimalValue;
  isUsCbp: boolean;
} {
  const isUsCbp = input.jurisdictionId === 'us-htsus';
  const agreement = resolvePreferentialTreatment({
    jurisdictionId: input.jurisdictionId,
    originCode: input.originCode,
    hsCode: input.hsCode,
  });

  const rawDiscountDec = input.applyExemption
    ? HUNDRED
    : input.hasCertificateOfOrigin && agreement.hasAgreement
      ? toNonNegativeDecimal(input.preferentialDiscountOverridePercent ?? agreement.discountPercent)
      : ZERO;
  const effectiveDiscountDec = rawDiscountDec.greaterThan(HUNDRED) ? HUNDRED : rawDiscountDec;
  const effectiveAntidumpingDec = input.applyAntidumping ? toNonNegativeDecimal(input.antidumpingPercent) : ZERO;
  const mpfWaived = Boolean(isUsCbp && input.hasCertificateOfOrigin && agreement.waivesCustomsFee);
  const effectiveCustomsFeeDec = mpfWaived ? ZERO : toNonNegativeDecimal(input.customsFeePercent);
  const effectiveVatDec = input.applyExemption ? ZERO : toNonNegativeDecimal(input.vatPercent);

  const preferences: AppliedPreferenceOrExemption[] = [];
  if (effectiveDiscountDec.greaterThan(0)) {
    preferences.push({
      authorityRef: input.applyExemption ? 'EXEMPTION' : agreement.agreementName,
      targetTaxCode: 'AD_VALOREM',
      reductionPct: effectiveDiscountDec.toFixed(),
      effectiveFrom: DEFAULT_DATE,
    });
  }
  if (input.applyExemption) {
    preferences.push({ authorityRef: 'EXEMPTION_VAT', targetTaxCode: 'VAT', reductionPct: '100', effectiveFrom: DEFAULT_DATE });
  }

  const taxes: TaxComponentRule[] = [
    taxRule('AD_VALOREM', 'Ad Valorem', 1, 'CUSTOMS_VALUE', toSafeDecimalStr(input.baseAdValoremPercent)),
    taxRule('ANTIDUMPING', 'Antidumping', 2, 'CUSTOMS_VALUE', effectiveAntidumpingDec.toFixed()),
    taxRule('CUSTOMS_FEE', 'Tasa Aduanera', 3, 'CUSTOMS_VALUE', effectiveCustomsFeeDec.toFixed()),
    taxRule('VAT', 'IVA', 4, 'ACCUMULATED', toSafeDecimalStr(input.vatPercent)),
  ];

  const settlementCode = input.jurisdictionId.startsWith('ve') ? 'VES' : 'USD';
  const rawFx = Number.isFinite(input.exchangeRate) && input.exchangeRate > 0 ? input.exchangeRate : 1;
  const fxDec = new EngineDecimal(rawFx).greaterThan(MIN_EXCHANGE_RATE) ? new EngineDecimal(rawFx) : MIN_EXCHANGE_RATE;

  return {
    item: {
      calculationDate: DEFAULT_DATE,
      incoterm: input.incoterm,
      invoiceAmount: toSafeDecimalStr(input.invoiceAmount),
      originInlandFreight: toSafeDecimalStr(input.originChargesAmount),
      internationalFreight: toSafeDecimalStr(input.freightAmount),
      insuranceAmount: toSafeDecimalStr(input.insuranceAmount),
    },
    schedule: {
      jurisdictionCode: input.jurisdictionId.slice(0, 2).toUpperCase(),
      scheduleVersionId: `${input.jurisdictionId}-v2`,
      tariffCode: input.hsCode,
      effectiveFrom: DEFAULT_DATE,
      valuationBasis: isUsCbp ? 'FOB' : 'CIF',
      valuationCurrency: USD_POLICY,
      settlementCurrency: { ...USD_POLICY, code: settlementCode },
      taxes,
      preferences,
    },
    fxSnapshot: {
      sourceAuthority: settlementCode === 'VES' ? 'BCV' : 'FX',
      fromCurrency: 'USD',
      toCurrency: settlementCode,
      rate: fxDec.toFixed(),
      publishedAt: DEFAULT_DATE,
      effectiveFrom: DEFAULT_DATE,
    },
    agreement,
    effectiveDiscountDec,
    effectiveAntidumpingDec,
    effectiveCustomsFeeDec,
    effectiveVatDec,
    isUsCbp,
  };
}
