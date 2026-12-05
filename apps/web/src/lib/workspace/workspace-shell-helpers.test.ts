import { describe, expect, it } from 'vitest';
import type { A2UICanvasComponent } from '@tariffos/shared-types';
import { getLatestCanvasComponents } from './thread-mutations';
import type { WorkspaceThread } from './types';
import { resolveThreadConsignee } from './workspace-shell-helpers';

function makeThread(overrides?: Partial<WorkspaceThread>): WorkspaceThread {
  return {
    id: 'thread-1',
    title: 'Factura',
    jurisdictionId: 've',
    status: 'regular',
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
    messages: [],
    ...overrides,
  };
}

describe('resolveThreadConsignee', () => {
  it('returns null when thread is null and no activeComponents have consignee', () => {
    expect(resolveThreadConsignee(null, [])).toBeNull();
  });

  it('extracts trimmed consignee from activeComponents batch_manifest', () => {
    const comps: A2UICanvasComponent[] = [
      {
        type: 'batch_manifest',
        id: 'bm-1',
        title: 'Manifiesto',
        currencyCode: 'USD',
        consignee: '  Casa de Representación 2N, C. A.  ',
        items: [],
      },
    ];
    expect(resolveThreadConsignee(makeThread(), comps)).toBe('Casa de Representación 2N, C. A.');
  });

  it('falls back to latest message document_summary consignee when canvas has none', () => {
    const thread = makeThread({
      messages: [
        {
          id: 'm1',
          role: 'assistant',
          text: 'Listo',
          createdAt: '2026-12-04T00:00:00.000Z',
          jurisdictionId: 've',
          envelope: {
            assistantMessage: 'Listo',
            classificationStatus: 'classified',
            inlineComponents: [
              {
                type: 'document_summary',
                id: 'ds-1',
                docTypesDetected: ['commercial_invoice'],
                documentReference: 'FACTURA.pdf',
                itemsCount: 6,
                isBatch: true,
                consignee: 'Empresas Polar, C.A.',
              },
            ],
            canvasComponents: [],
          },
        },
      ],
    });
    expect(resolveThreadConsignee(thread, [])).toBe('Empresas Polar, C.A.');
  });

  it('ignores blank consignee strings', () => {
    const comps: A2UICanvasComponent[] = [
      {
        type: 'batch_manifest',
        id: 'bm-2',
        title: 'Manifiesto',
        currencyCode: 'USD',
        consignee: '   ',
        items: [],
      },
    ];
    expect(resolveThreadConsignee(makeThread(), comps)).toBeNull();
  });
});

describe('getLatestCanvasComponents hydration fallback', () => {
  it('enriches persisted batch_manifest metadata from message prose and document_summary', () => {
    const thread = makeThread({
      messages: [
        {
          id: 'm1',
          role: 'assistant',
          text: 'Resumen ejecutivo: factura Nº 2026NVB076 (06/07/2026) origen China, consignatario Casa de Representación 2N, C. A. en Caracas, Incoterm CIF Shanghai–La Guaira y total declarado de US$ 30.020.',
          createdAt: '2026-12-04T00:00:00.000Z',
          jurisdictionId: 've',
          envelope: {
            assistantMessage: 'Listo',
            classificationStatus: 'needs_details',
            inlineComponents: [
              {
                type: 'document_summary',
                id: 'ds-1',
                docTypesDetected: ['commercial_invoice'],
                documentReference: 'FACTURA (3).pdf',
                routeOrIncoterm: 'CIF Shanghai–La Guaira',
                totalDeclaredValue: 'US$ 30.020',
                itemsCount: 6,
                isBatch: true,
              },
            ],
            canvasComponents: [
              {
                type: 'batch_manifest',
                id: 'bm-1',
                title: 'Manifiesto de Clasificación en Lote',
                currencyCode: 'USD',
                items: [],
              },
            ],
          },
        },
      ],
    });

    const comps = getLatestCanvasComponents(thread, null);
    const batch = comps[0];
    expect(batch?.type).toBe('batch_manifest');
    if (batch?.type === 'batch_manifest') {
      expect(batch.documentReference).toBe('2026NVB076');
      expect(batch.documentDate).toBe('06/07/2026');
      expect(batch.consignee).toBe('Casa de Representación 2N, C. A.');
      expect(batch.countryOfOrigin).toBe('China');
      expect(batch.routeOrIncoterm).toBe('CIF Shanghai–La Guaira');
      expect(batch.totalDeclaredValue).toBe('US$ 30.020');
    }
  });
});
