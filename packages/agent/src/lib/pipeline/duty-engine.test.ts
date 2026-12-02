import { describe, expect, it } from 'vitest';
import {
  DutyCalculationResultSchema,
  type CommercialItemValuationInput,
  type ExchangeRateSnapshot,
  type JurisdictionScheduleSnapshot,
} from './duty-v2-types.js';
import { assertTemporalValidity, computeCustomsValuation, TemporalValidityError } from './duty-valuation.js';
import { calculateCustomsDuties } from './duty-engine.js';

const USD_POLICY = {
  code: 'USD',
  minorUnits: 2,
  stepPrecision: 6,
  roundingMode: 'HALF_UP' as const,
};

const VES_POLICY = {
  code: 'VES',
  minorUnits: 2,
  stepPrecision: 6,
  roundingMode: 'HALF_UP' as const,
};

function veSchedule(overrides?: Partial<JurisdictionScheduleSnapshot>): JurisdictionScheduleSnapshot {
  return {
    jurisdictionCode: 'VE',
    scheduleVersionId: 've-dec-4944-2026',
    tariffCode: '8471309090',
    effectiveFrom: '2026-01-01',
    effectiveTo: '2026-12-31',
    valuationBasis: 'CIF',
    valuationCurrency: USD_POLICY,
    settlementCurrency: VES_POLICY,
    taxes: [
      {
        taxCode: 'IVA',
        label: 'IVA Importación',
        sequence: 30,
        baseSelector: 'ACCUMULATED',
        formula: 'AD_VALOREM',
        rate: '16',
      },
      {
        taxCode: 'AD_VALOREM',
        label: 'Ad-Valorem (AEC)',
        sequence: 10,
        baseSelector: 'CUSTOMS_VALUE',
        formula: 'AD_VALOREM',
        rate: '16',
      },
      {
        taxCode: 'TSA',
        label: 'Tasa por Servicio Aduanero',
        sequence: 20,
        baseSelector: 'CUSTOMS_VALUE',
        formula: 'AD_VALOREM',
        rate: '1',
      },
    ],
    preferences: [],
    ...overrides,
  };
}

const BCV_FX: ExchangeRateSnapshot = {
  sourceAuthority: 'BCV',
  fromCurrency: 'USD',
  toCurrency: 'VES',
  rate: '45.3215',
  publishedAt: '2026-12-01T14:00:00Z',
  effectiveFrom: '2026-12-01',
  effectiveTo: '2026-12-02',
};

describe('duty-valuation (v2)', () => {
  it('enforces temporal validity against calculationDate', () => {
    expect(() =>
      assertTemporalValidity('2026-06-15', '2026-01-01', '2026-12-31', 'schedule'),
    ).not.toThrow();

    expect(() =>
      assertTemporalValidity('2025-12-31', '2026-01-01', '2026-12-31', 'schedule'),
    ).toThrow(TemporalValidityError);

    expect(() =>
      assertTemporalValidity('2027-01-01', '2026-01-01', '2026-12-31', 'schedule'),
    ).toThrow(TemporalValidityError);
  });

  it('normalizes Incoterms to CIF and applies statutory insurance fallback + WTO adjustments', () => {
    const schedule = veSchedule({ statutoryInsuranceRatePct: '1.5' });
    const item: CommercialItemValuationInput = {
      calculationDate: '2026-12-02',
      incoterm: 'EXW',
      invoiceAmount: '1000.00',
      originInlandFreight: '50.00',
      internationalFreight: '150.00',
      wtoAdditions: '25.00',
      wtoDeductions: '10.00',
    };

    const val = computeCustomsValuation(item, schedule);
    // CFR base = 1000 + 50 + 150 = 1200; statutory insurance = 1.5% of 1200 = 18
    // Customs value = 1200 + 18 + 25 - 10 = 1233
    expect(val.addedOriginFreight.toFixed(2)).toBe('50.00');
    expect(val.addedInternationalFreight.toFixed(2)).toBe('150.00');
    expect(val.addedInsurance.toFixed(2)).toBe('18.00');
    expect(val.customsValue.toFixed(2)).toBe('1233.00');
  });

  it('excludes international freight and insurance under FOB valuation basis', () => {
    const schedule = veSchedule({
      jurisdictionCode: 'US',
      valuationBasis: 'FOB',
      settlementCurrency: USD_POLICY,
    });
    const item: CommercialItemValuationInput = {
      calculationDate: '2026-12-02',
      incoterm: 'EXW',
      invoiceAmount: '1000.00',
      originInlandFreight: '50.00',
      internationalFreight: '200.00',
      insuranceAmount: '40.00',
    };

    const val = computeCustomsValuation(item, schedule);
    expect(val.addedOriginFreight.toFixed(2)).toBe('50.00');
    expect(val.addedInternationalFreight.toFixed(2)).toBe('0.00');
    expect(val.addedInsurance.toFixed(2)).toBe('0.00');
    expect(val.customsValue.toFixed(2)).toBe('1050.00');
  });
});

describe('duty-engine (v2)', () => {
  it('executes taxes sorted by sequence with exact decimal precision and FX settlement', () => {
    const item: CommercialItemValuationInput = {
      calculationDate: '2026-12-02',
      incoterm: 'CIF',
      invoiceAmount: '1000.00',
    };

    const res = calculateCustomsDuties(item, veSchedule(), BCV_FX);
    expect(() => DutyCalculationResultSchema.parse(res)).not.toThrow();

    expect(res.steps.map((s) => s.taxCode)).toEqual(['AD_VALOREM', 'TSA', 'IVA']);
    expect(res.customsValue).toBe('1000.00');
    expect(res.steps[0]?.amountInValuationCurrency).toBe('160.00');
    expect(res.steps[1]?.amountInValuationCurrency).toBe('10.00');
    // IVA base = 1000 + 160 + 10 = 1170 -> 16% = 187.20
    expect(res.steps[2]?.baseAmount).toBe('1170.00');
    expect(res.steps[2]?.amountInValuationCurrency).toBe('187.20');
    expect(res.totalTaxes).toBe('357.20');
    expect(res.landedCost).toBe('1357.20');
    // 1357.20 * 45.3215 = 61510.3398 -> 61510.34
    expect(res.settlementLandedCost).toBe('61510.34');
    expect(res.fxApplied?.sourceAuthority).toBe('BCV');
  });

  it('avoids IEEE 754 rounding drift and honors HALF_UP vs HALF_EVEN and minorUnits=0', () => {
    const scheduleHalfUp = veSchedule({
      settlementCurrency: USD_POLICY,
      taxes: [
        {
          taxCode: 'FEE',
          label: 'Precision Fee',
          sequence: 10,
          baseSelector: 'CUSTOMS_VALUE',
          formula: 'AD_VALOREM',
          rate: '10',
        },
      ],
    });
    const halfUpRes = calculateCustomsDuties(
      { calculationDate: '2026-12-02', incoterm: 'CIF', invoiceAmount: '10.05' },
      scheduleHalfUp,
    );
    // 10.05 * 10% = 1.005 -> HALF_UP = 1.01
    expect(halfUpRes.steps[0]?.amountInValuationCurrency).toBe('1.01');

    const scheduleHalfEven = veSchedule({
      valuationCurrency: { ...USD_POLICY, roundingMode: 'HALF_EVEN' },
      settlementCurrency: { ...USD_POLICY, roundingMode: 'HALF_EVEN' },
      taxes: scheduleHalfUp.taxes,
    });
    const halfEvenRes = calculateCustomsDuties(
      { calculationDate: '2026-12-02', incoterm: 'CIF', invoiceAmount: '10.05' },
      scheduleHalfEven,
    );
    // 10.05 * 10% = 1.005 -> HALF_EVEN = 1.00
    expect(halfEvenRes.steps[0]?.amountInValuationCurrency).toBe('1.00');

    const clpPolicy = { code: 'CLP', minorUnits: 0, stepPrecision: 4, roundingMode: 'HALF_UP' as const };
    const clpRes = calculateCustomsDuties(
      { calculationDate: '2026-12-02', incoterm: 'CIF', invoiceAmount: '1000' },
      veSchedule({
        valuationCurrency: clpPolicy,
        settlementCurrency: clpPolicy,
        taxes: [
          {
            taxCode: 'ADV',
            label: 'Ad-Valorem',
            sequence: 10,
            baseSelector: 'CUSTOMS_VALUE',
            formula: 'AD_VALOREM',
            rate: '6.5',
          },
        ],
      }),
    );
    expect(clpRes.steps[0]?.amountInValuationCurrency).toBe('65');
    expect(clpRes.landedCost).toBe('1065');
  });

  it('supports SPECIFIC per-unit taxes, FIXED_FEE, min/max caps, and temporally valid preferences', () => {
    const schedule = veSchedule({
      jurisdictionCode: 'US',
      valuationBasis: 'FOB',
      settlementCurrency: USD_POLICY,
      taxes: [
        {
          taxCode: 'ADV',
          label: 'Ad-Valorem',
          sequence: 10,
          baseSelector: 'CUSTOMS_VALUE',
          formula: 'AD_VALOREM',
          rate: '10',
        },
        {
          taxCode: 'MPF',
          label: 'Merchandise Processing Fee',
          sequence: 20,
          baseSelector: 'CUSTOMS_VALUE',
          formula: 'AD_VALOREM',
          rate: '0.3464',
          minCapInValuationCurrency: '31.67',
          maxCapInValuationCurrency: '614.35',
        },
        {
          taxCode: 'EXCISE_KG',
          label: 'Specific Excise',
          sequence: 30,
          baseSelector: 'PHYSICAL_UNIT',
          formula: 'SPECIFIC',
          rate: '2.5',
          unitKey: 'kg',
        },
        {
          taxCode: 'DOC_FEE',
          label: 'Entry Filing Fee',
          sequence: 40,
          baseSelector: 'CUSTOMS_VALUE',
          formula: 'FIXED_FEE',
          rate: '15.00',
        },
      ],
      preferences: [
        {
          authorityRef: 'EXPIRED-DECREE-2025',
          targetTaxCode: 'ADV',
          reductionPct: '100',
          effectiveFrom: '2025-01-01',
          effectiveTo: '2025-12-31',
        },
        {
          authorityRef: 'ACTIVE-TLC-2026',
          targetTaxCode: 'ADV',
          reductionPct: '50',
          effectiveFrom: '2026-01-01',
          effectiveTo: '2026-12-31',
        },
      ],
    });

    const res = calculateCustomsDuties(
      {
        calculationDate: '2026-12-02',
        incoterm: 'FOB',
        invoiceAmount: '1000.00',
        physicalQuantities: { kg: '10' },
      },
      schedule,
    );

    // ADV: 10% with 50% active reduction (expired ignored) = 5% of 1000 = 50.00
    expect(res.steps[0]?.appliedPreferences).toEqual(['ACTIVE-TLC-2026']);
    expect(res.steps[0]?.amountInValuationCurrency).toBe('50.00');
    // MPF: 0.3464% of 1000 = 3.464 -> minCap 31.67
    expect(res.steps[1]?.amountInValuationCurrency).toBe('31.67');
    // EXCISE_KG: 10 kg * 2.5 = 25.00
    expect(res.steps[2]?.amountInValuationCurrency).toBe('25.00');
    // DOC_FEE: fixed 15.00
    expect(res.steps[3]?.amountInValuationCurrency).toBe('15.00');
    // Total taxes = 50 + 31.67 + 25 + 15 = 121.67
    expect(res.totalTaxes).toBe('121.67');
    expect(res.landedCost).toBe('1121.67');
  });

  it('rejects expired FX snapshot on calculationDate', () => {
    const expiredFx: ExchangeRateSnapshot = {
      ...BCV_FX,
      effectiveFrom: '2026-11-01',
      effectiveTo: '2026-11-30',
    };
    expect(() =>
      calculateCustomsDuties(
        { calculationDate: '2026-12-02', incoterm: 'CIF', invoiceAmount: '100' },
        veSchedule(),
        expiredFx,
      ),
    ).toThrow(TemporalValidityError);
  });
});
