import { describe, expect, it } from 'vitest';
import { shouldUseLlmInvoiceExtraction } from './tabular-heuristic.js';

describe('shouldUseLlmInvoiceExtraction', () => {
  it('returns false for clean pipe-delimited or CSV invoices and true for sparse/prose text', () => {
    const cleanPipe = [
      'SKU | Descripcion | Origen | CIF',
      'INV-5KW | Inversor solar 5kW | CN | 1200',
      'PNL-550 | Panel solar 550W | CN | 300',
    ].join('\n');
    expect(shouldUseLlmInvoiceExtraction(cleanPipe)).toBe(false);

    const cleanCsv = [
      'sku,description,origin,cif',
      'A1,Tornillo M8 acero inoxidable,US,150',
      'A2,Tuerca hexagonal M8,US,80',
    ].join('\n');
    expect(shouldUseLlmInvoiceExtraction(cleanCsv)).toBe(false);

    expect(shouldUseLlmInvoiceExtraction('')).toBe(true);
    expect(shouldUseLlmInvoiceExtraction('Page 1')).toBe(true);

    const irregularInvoice = [
      'COMMERCIAL INVOICE #INV-2026-881',
      'Exporter: Shenzhen SunPower Tech Co., Ltd.',
      '1. Hybrid Solar Inverter 5kW 48V MPPT Total $2,480.00 Origin: China',
      'Ocean Freight: $420.00 USD',
    ].join('\n');
    expect(shouldUseLlmInvoiceExtraction(irregularInvoice)).toBe(true);
  });
});
