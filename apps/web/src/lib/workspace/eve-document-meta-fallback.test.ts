import { describe, expect, it } from 'vitest';
import { A2UIEnvelopeSchema } from '@tariffos/shared-types';
import {
  enrichEnvelopeDocumentMeta,
  extractDocumentMetaFromText,
  isZeroDeclaredValue,
} from './eve-document-meta-fallback';

describe('eve-document-meta-fallback', () => {
  const sampleProse =
    'Recibí la factura Nº 2026NVB076 con origen China y destino Venezuela. Resumen ejecutivo: factura Nº 2026NVB076 (06/07/2026) con 6 líneas, consignatario Casa de Representación 2N, C. A. en Caracas, Incoterm CIF Shanghai–La Guaira y total declarado de US$ 30.020.';

  it('extracts invoice number, date, consignee, origin, incoterm, and total from assistant prose', () => {
    const meta = extractDocumentMetaFromText(sampleProse);
    expect(meta).toEqual({
      documentReference: '2026NVB076',
      documentDate: '06/07/2026',
      consignee: 'Casa de Representación 2N, C. A.',
      countryOfOrigin: 'China',
      routeOrIncoterm: 'CIF Shanghai–La Guaira',
      totalDeclaredValue: 'US$ 30.020',
    });
  });

  it('backfills missing batch_manifest and replaces USD 0.00 placeholders', () => {
    const envelope = A2UIEnvelopeSchema.parse({
      assistantMessage: 'Lote procesado',
      classificationStatus: 'needs_details',
      inlineComponents: [
        {
          type: 'document_summary',
          id: 'doc-1',
          docTypesDetected: ['commercial_invoice'],
          documentReference: 'FACTURA (3).pdf',
          totalDeclaredValue: 'USD 0.00',
          itemsCount: 6,
          isBatch: true,
        },
      ],
      canvasComponents: [
        {
          type: 'batch_manifest',
          id: 'batch-1',
          title: 'Manifiesto de Clasificación en Lote',
          documentReference: 'FACTURA (3).pdf',
          currencyCode: 'USD',
          totalDeclaredValue: 'USD 0.00',
          items: [],
        },
      ],
    });

    const enriched = enrichEnvelopeDocumentMeta(envelope, sampleProse);
    const batch = enriched?.canvasComponents[0];
    expect(batch?.type).toBe('batch_manifest');
    if (batch?.type === 'batch_manifest') {
      expect(batch.documentDate).toBe('06/07/2026');
      expect(batch.consignee).toBe('Casa de Representación 2N, C. A.');
      expect(batch.countryOfOrigin).toBe('China');
      expect(batch.routeOrIncoterm).toBe('CIF Shanghai–La Guaira');
      expect(batch.totalDeclaredValue).toBe('US$ 30.020');
    }
  });

  it('copies document_summary metadata onto batch_manifest even when plainText is empty', () => {
    const envelope = A2UIEnvelopeSchema.parse({
      assistantMessage: 'Lote procesado',
      classificationStatus: 'needs_details',
      inlineComponents: [
        {
          type: 'document_summary',
          id: 'doc-2',
          docTypesDetected: ['commercial_invoice'],
          documentReference: '2026NVB076',
          consignee: 'Casa de Representación 2N, C. A.',
          routeOrIncoterm: 'CIF Shanghai–La Guaira',
          totalDeclaredValue: 'US$ 30.020',
          itemsCount: 6,
          isBatch: true,
        },
      ],
      canvasComponents: [
        {
          type: 'batch_manifest',
          id: 'batch-2',
          title: 'Manifiesto de Clasificación en Lote',
          currencyCode: 'USD',
          items: [],
        },
      ],
    });

    const enriched = enrichEnvelopeDocumentMeta(envelope, '');
    const batch = enriched?.canvasComponents[0];
    expect(batch?.type).toBe('batch_manifest');
    if (batch?.type === 'batch_manifest') {
      expect(batch.documentReference).toBe('2026NVB076');
      expect(batch.consignee).toBe('Casa de Representación 2N, C. A.');
      expect(batch.routeOrIncoterm).toBe('CIF Shanghai–La Guaira');
      expect(batch.totalDeclaredValue).toBe('US$ 30.020');
    }
  });

  it('captures single-digit total amounts without trailing sentence punctuation', () => {
    const meta = extractDocumentMetaFromText('Resumen: factura Nº INV-1001 con total declarado de USD 5.');
    expect(meta.totalDeclaredValue).toBe('USD 5');
  });

  it('detects complete zero amounts without misclassifying USD 10,0 or USD 10.00', () => {
    expect(isZeroDeclaredValue('USD 0.00')).toBe(true);
    expect(isZeroDeclaredValue('US$ 0,0')).toBe(true);
    expect(isZeroDeclaredValue('USD 10,0')).toBe(false);
    expect(isZeroDeclaredValue('USD 10.00')).toBe(false);
  });

  it('skips prose total backfill when multiple totals or a different invoice ref are present, preserving nonzero totals', () => {
    const multiTotalProse =
      'Factura Nº INV-1001 total declarado de USD 100. Factura Nº INV-1002 total declarado de USD 200.';
    expect(extractDocumentMetaFromText(multiTotalProse).totalDeclaredValue).toBeUndefined();

    const envelope = A2UIEnvelopeSchema.parse({
      assistantMessage: 'Lote',
      classificationStatus: 'needs_details',
      inlineComponents: [],
      canvasComponents: [
        {
          type: 'batch_manifest',
          id: 'batch-mismatch',
          title: 'Manifiesto',
          documentReference: 'INV-9999',
          currencyCode: 'USD',
          totalDeclaredValue: 'USD 0.00',
          items: [],
        },
        {
          type: 'batch_manifest',
          id: 'batch-existing',
          title: 'Manifiesto 2',
          documentReference: 'INV-1001',
          currencyCode: 'USD',
          totalDeclaredValue: 'USD 450.00',
          items: [],
        },
      ],
    });

    const singleProseOtherInvoice = 'Resumen: factura Nº INV-1001 con total declarado de USD 120.';
    const enriched = enrichEnvelopeDocumentMeta(envelope, singleProseOtherInvoice);
    const first = enriched?.canvasComponents[0];
    const second = enriched?.canvasComponents[1];
    if (first?.type === 'batch_manifest') {
      expect(first.totalDeclaredValue).toBe('USD 0.00');
    }
    if (second?.type === 'batch_manifest') {
      expect(second.totalDeclaredValue).toBe('USD 450.00');
    }
  });
});
