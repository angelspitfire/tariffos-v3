import { describe, expect, it } from 'vitest';
import {
  DETERMINISTIC_ENGINE_VERSION,
  resolveDeterministicTariffBatch,
} from './deterministic-tariff-batch.js';
import { calculateFullDuties } from './duties.js';

describe('resolveDeterministicTariffBatch', () => {
  it('computes identical duties to calculateFullDuties with deterministic inputHash and engineVersion', async () => {
    const result = await resolveDeterministicTariffBatch({
      jurisdictionId: 'VE',
      incoterm: 'CIF',
      items: [
        {
          lineNumber: 1,
          sku: 'PUMP-01',
          description: 'Bomba centrífuga industrial',
          hsCode: '8413.70.10.00',
          originCode: 'US',
          quantity: 2,
          unitValue: 500,
          adValoremRate: 12,
          ivaRate: 16,
          customsFeeRate: 1,
        },
        {
          lineNumber: 2,
          sku: 'VALVE-02',
          description: 'Válvula de acero inoxidable',
          hsCode: '8481.80.99.00',
          originCode: 'CO',
          quantity: 1,
          unitValue: 250,
          adValoremRate: 10,
          ivaRate: 16,
          customsFeeRate: 1,
        },
      ],
    });

    expect(result.engineVersion).toBe(DETERMINISTIC_ENGINE_VERSION);
    expect(result.inputHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.itemCount).toBe(2);
    expect(result.items).toHaveLength(2);

    const directLine1 = calculateFullDuties({
      jurisdictionId: 'VE',
      hsCode: '8413.70.10.00',
      originCode: 'US',
      incoterm: 'CIF',
      invoiceAmount: 1000,
      originChargesAmount: 0,
      freightAmount: 0,
      insuranceAmount: 0,
      baseAdValoremPercent: 12,
      vatPercent: 16,
      customsFeePercent: 1,
      exchangeRate: 1,
      applyExemption: false,
      hasCertificateOfOrigin: false,
      applyAntidumping: false,
      antidumpingPercent: 0,
    });

    expect(result.items[0]?.duties.customsValue).toBe(directLine1.customsValue);
    expect(result.items[0]?.duties.adValoremAmount).toBe(directLine1.adValoremAmount);
    expect(result.items[0]?.duties.vatAmount).toBe(directLine1.vatAmount);
    expect(result.items[0]?.duties.totalTaxes).toBe(directLine1.totalTaxes);
    expect(result.items[0]?.duties.landedCost).toBe(directLine1.landedCost);

    expect(result.totals.customsValue).toBe(1250);
    expect(result.totals.totalTaxes).toBeGreaterThan(0);
    expect(result.totals.landedCost).toBeGreaterThan(1250);
  });

  it('produces the exact same inputHash regardless of item property order', async () => {
    const first = await resolveDeterministicTariffBatch({
      jurisdictionId: 'VE',
      incoterm: 'FOB',
      items: [
        {
          lineNumber: 1,
          hsCode: '8504.40.90.00',
          originCode: 'CN',
          quantity: 3,
          unitValue: 100,
          adValoremRate: 14,
          ivaRate: 16,
          customsFeeRate: 1,
        },
      ],
    });

    const second = await resolveDeterministicTariffBatch({
      incoterm: 'FOB',
      jurisdictionId: 'VE',
      items: [
        {
          customsFeeRate: 1,
          ivaRate: 16,
          adValoremRate: 14,
          unitValue: 100,
          quantity: 3,
          originCode: 'CN',
          hsCode: '8504.40.90.00',
          lineNumber: 1,
        },
      ],
    });

    expect(first.inputHash).toBe(second.inputHash);
  });

  it('runs official schedule audit when officialRecord is provided', async () => {
    const result = await resolveDeterministicTariffBatch({
      jurisdictionId: 'VE',
      incoterm: 'CIF',
      items: [
        {
          lineNumber: 1,
          hsCode: '8413.70.10.00',
          originCode: 'US',
          quantity: 1,
          unitValue: 1000,
          adValoremRate: 12,
          ivaRate: 16,
          customsFeeRate: 1,
          officialRecord: {
            hsCode: '8413.70.10.00',
            description: 'Bombas centrífugas',
            adValoremRate: 12,
            ivaRate: 16,
            unit: 'u',
            legalRegime: 'General',
            permits: [],
            prohibited: false,
          },
        },
      ],
    });

    expect(result.items[0]?.audit?.matched).toBe(true);
    expect(result.items[0]?.audit?.codeDigitsMatch).toBe(true);
  });
});
