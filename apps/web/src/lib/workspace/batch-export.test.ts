// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { A2UIBatchItem } from '@tariffos/shared-types';
import {
  buildBatchCsvFilename,
  buildBatchManifestCsv,
  buildBatchManifestPdfBlob,
  buildBatchPdfFilename,
  downloadBatchManifestCsv,
  downloadBatchManifestPdf,
} from './batch-export';

const SAMPLE_ITEMS: A2UIBatchItem[] = [
  {
    lineNumber: 1,
    skuOrRef: 'VALV-01',
    description: 'Válvula solenoide de bronce, 1/2"',
    sourceDoc: 'factura-184.xlsx',
    quantityText: '10 u',
    fobValue: 450.5,
    currencyCode: 'USD',
    hsCode: '8481.80.99.00',
    adValoremPercent: 14,
    vatPercent: 16,
    legalRegime: 'RL-3',
    status: 'classified',
    confidencePct: 96,
    officialDescription: 'Las demás válvulas',
    permits: [{ code: 'RL-3', name: 'Permiso sanitario', organism: 'MPPS' }],
  },
  {
    lineNumber: 2,
    description: 'Motor eléctrico trifásico 5 HP',
    sourceDoc: 'factura-184.xlsx',
    quantityText: '2 u',
    fobValue: 1800,
    currencyCode: 'USD',
    hsCode: '8501.52.10.00',
    adValoremPercent: 10,
    vatPercent: 16,
    legalRegime: 'Libre',
    status: 'needs_review',
    confidencePct: 72,
  },
];

describe('batch-export', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds a UTF-8 BOM CSV with escaped cells, duties, permits, and status labels', () => {
    const csv = buildBatchManifestCsv('Factura #184', 'USD', SAMPLE_ITEMS);
    expect(csv.startsWith('\uFEFF')).toBe(true);

    const lines = csv.slice(1).split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('Código SA');
    expect(lines[0]).toContain('Ad-Valorem (%)');
    expect(lines[0]).toContain('Régimen Legal');
    expect(lines[1]).toContain('"Válvula solenoide de bronce, 1/2"""');
    expect(lines[1]).toContain('8481.80.99.00');
    expect(lines[1]).toContain('14');
    expect(lines[1]).toContain('Clasificado');
    expect(lines[1]).toContain('RL-3 (MPPS)');
    expect(lines[2]).toContain('Pendiente');
  });

  it('builds sanitized filenames for CSV and PDF exports', () => {
    expect(buildBatchCsvFilename('Factura COM-2026 / #09')).toBe('Lote-Haforis-Factura-COM-2026-09.csv');
    expect(buildBatchPdfFilename('Factura COM-2026 / #09')).toBe('Manifiesto-Haforis-Factura-COM-2026-09.pdf');
  });

  it('creates an application/pdf Blob with valid PDF header bytes', async () => {
    const blob = buildBatchManifestPdfBlob('Manifiesto Prueba', 'USD', SAMPLE_ITEMS, 'Venezuela (SENIAT)');
    expect(blob.type).toBe('application/pdf');
    const text = new TextDecoder().decode(await blob.arrayBuffer());
    expect(text.startsWith('%PDF-')).toBe(true);
    expect(text).toContain('8481.80.99.00');
  });

  it('triggers browser downloads and revokes object URLs for CSV and PDF', () => {
    const createObjectURL = vi.fn<() => string>(() => 'blob:haforis/batch-test');
    const revokeObjectURL = vi.fn<(url: string) => void>();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const csvName = downloadBatchManifestCsv('Factura 184', 'USD', SAMPLE_ITEMS);
    const pdfName = downloadBatchManifestPdf('Factura 184', 'USD', SAMPLE_ITEMS, 'Venezuela (SENIAT)');

    expect(csvName).toBe('Lote-Haforis-Factura-184.csv');
    expect(pdfName).toBe('Manifiesto-Haforis-Factura-184.pdf');
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(clickSpy).toHaveBeenCalledTimes(2);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:haforis/batch-test');
  });
});
