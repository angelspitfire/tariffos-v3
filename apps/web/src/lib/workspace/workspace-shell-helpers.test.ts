import { describe, expect, it } from 'vitest';
import type { A2UICanvasComponent } from '@tariffos/shared-types';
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
