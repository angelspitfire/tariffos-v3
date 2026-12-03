import {
  calculateCustomsDuties,
  InMemoryFiscalContextResolver,
  type JurisdictionScheduleSnapshot,
} from '@tariffos/agent';
import { describe, expect, it, vi } from 'vitest';
import { createPrismaFiscalContextResolver } from '../fiscal-context-resolver.js';

function sampleSchedule(): JurisdictionScheduleSnapshot {
  return {
    jurisdictionCode: 'VE',
    scheduleVersionId: 've-decree-4944',
    tariffCode: '8504.40.90.00',
    effectiveFrom: '2024-01-01',
    valuationBasis: 'CIF',
    valuationCurrency: { code: 'USD', minorUnits: 2, stepPrecision: 6, roundingMode: 'HALF_UP' },
    settlementCurrency: { code: 'VES', minorUnits: 2, stepPrecision: 6, roundingMode: 'HALF_UP' },
    taxes: [
      { taxCode: 'AD_VALOREM', label: 'Ad Valorem', sequence: 1, baseSelector: 'CUSTOMS_VALUE', formula: 'AD_VALOREM', rate: '14' },
      { taxCode: 'IVA', label: 'IVA', sequence: 2, baseSelector: 'ACCUMULATED', formula: 'AD_VALOREM', rate: '16' },
    ],
    preferences: [],
  };
}

describe('FiscalContextResolverPort adapters', () => {
  it('resolves schedules and exchange rates deterministically in InMemoryFiscalContextResolver', async () => {
    const schedule = sampleSchedule();
    const resolver = new InMemoryFiscalContextResolver({
      schedules: [schedule],
      exchangeRates: [
        {
          sourceAuthority: 'BCV',
          fromCurrency: 'USD',
          toCurrency: 'VES',
          rate: '46.50',
          publishedAt: '2026-12-01',
          effectiveFrom: '2026-12-01',
        },
      ],
    });

    await expect(
      resolver.resolveScheduleAtDate({
        jurisdictionCode: 'VE',
        tariffCode: '8504409000',
        calculationDate: '2026-12-02',
      }),
    ).resolves.toEqual(schedule);

    await expect(
      resolver.resolveExchangeRateAtDate({
        fromCurrency: 'USD',
        toCurrency: 'VES',
        calculationDate: '2026-12-02',
      }),
    ).resolves.toMatchObject({ rate: '46.50', sourceAuthority: 'BCV' });
  });

  it('builds JurisdictionScheduleSnapshot and BCV FX snapshot via createPrismaFiscalContextResolver', async () => {
    const findFirst = vi.fn().mockResolvedValue({
      hsCode: '8504.40.90.00',
      adValorem: 14,
      iva: 16,
      customsFee: 1,
      validFromDate: new Date('2024-05-01T00:00:00Z'),
      validToDate: null,
    });
    const getBcvRates = vi.fn().mockResolvedValue({
      rates: {
        'USD/VES': { pair: 'USD/VES', rate: 48.25, valueDate: '2026-12-02', source: 'BCV' },
        'EUR/VES': { pair: 'EUR/VES', rate: 51.1, valueDate: '2026-12-02', source: 'BCV' },
      },
    });

    const resolver = createPrismaFiscalContextResolver({
      findTariffRow: findFirst,
      getBcvRates,
    });

    const schedule = await resolver.resolveScheduleAtDate({
      jurisdictionCode: 'VE',
      tariffCode: '8504409000',
      calculationDate: '2026-12-02',
    });
    expect(schedule).toMatchObject({
      jurisdictionCode: 'VE',
      tariffCode: '8504.40.90.00',
      valuationBasis: 'CIF',
      settlementCurrency: { code: 'VES', minorUnits: 2 },
    });
    expect(schedule?.taxes.map((t) => t.taxCode)).toEqual(['AD_VALOREM', 'CUSTOMS_FEE', 'VAT']);

    const fx = await resolver.resolveExchangeRateAtDate({
      fromCurrency: 'USD',
      toCurrency: 'VES',
      calculationDate: '2026-12-02',
    });
    expect(fx).toMatchObject({
      sourceAuthority: 'BCV',
      fromCurrency: 'USD',
      toCurrency: 'VES',
      rate: '48.25',
    });

    const duty = calculateCustomsDuties(
      { calculationDate: '2026-12-02', incoterm: 'CIF', invoiceAmount: '1000.00' },
      schedule!,
      fx!,
    );
    const vatStep = duty.steps.find((s) => s.taxCode === 'VAT');
    expect(vatStep?.amountInValuationCurrency).toBe('184.00');
    expect(duty.totalTaxes).toBe('334.00');
  });
});
