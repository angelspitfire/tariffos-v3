import { describe, expect, it } from 'vitest';
import type { WorkspaceThread } from './types';
import { computeMyQueueThreads, resolveTaskIntentBadge, threadHasDossier } from './task-intent';

function thread(overrides: Partial<WorkspaceThread>): WorkspaceThread {
  return {
    id: 't-1',
    title: 'Producto prueba',
    jurisdictionId: 've-seniat',
    status: 'regular',
    messages: [],
    createdAt: '2026-11-28T10:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
    ...overrides,
  };
}

describe('task-intent', () => {
  it('tags tasks accurately as Lote, Viabilidad, Valoración, Clasificación, or Consulta', () => {
    expect(resolveTaskIntentBadge(thread({ processKind: 'invoice_batch' }))).toEqual({ intent: 'batch', label: 'Lote' });
    expect(resolveTaskIntentBadge(thread({ processKind: 'oga_escalation' }))).toEqual({ intent: 'viability', label: 'Viabilidad' });
    expect(
      resolveTaskIntentBadge(
        thread({
          messages: [{ id: 'u1', role: 'user', text: '¿Qué permisos SENCAMER necesito para traer bombas?', createdAt: '', jurisdictionId: 've-seniat' }],
        }),
      ),
    ).toEqual({ intent: 'viability', label: 'Viabilidad' });

    expect(resolveTaskIntentBadge(thread({ processKind: 'cif_simulation' }))).toEqual({ intent: 'valuation', label: 'Valoración' });
    expect(
      resolveTaskIntentBadge(
        thread({
          messages: [{ id: 'u1', role: 'user', text: 'Calcula valor CIF y liquidación de USD 4000', createdAt: '', jurisdictionId: 've-seniat' }],
        }),
      ),
    ).toEqual({ intent: 'valuation', label: 'Valoración' });

    expect(
      resolveTaskIntentBadge(
        thread({
          processKind: 'single_ruling',
          messages: [
            {
              id: 'a1',
              role: 'assistant',
              text: 'Listo',
              createdAt: '',
              jurisdictionId: 've-seniat',
              envelope: {
                assistantMessage: 'Listo',
                classificationStatus: 'classified',
                inlineComponents: [],
                canvasComponents: [
                  {
                    type: 'dossier',
                    id: 'd1',
                    title: 'Dictamen',
                    hsCode: '8504.40.90.00',
                    officialDescription: 'Convertidores',
                    jurisdictionName: 'VE',
                    rgiSteps: [],
                    legalNotes: [],
                    technicalSpecs: [],
                    permits: [],
                    reviewStatus: 'draft_ai',
                  },
                ],
              },
            },
          ],
        }),
      ),
    ).toEqual({ intent: 'classification', label: 'Clasificación' });

    expect(resolveTaskIntentBadge(thread({ processKind: 'quick_lookup' }))).toEqual({ intent: 'lookup', label: 'Consulta' });
  });

  it('computes role-aware My Queue and detects whether a thread has a dossier', () => {
    const revMine = thread({ id: 'rev-1', operationalStatus: 'in_review', assignedToUserId: 'u-rev' });
    const revPool = thread({ id: 'rev-2', operationalStatus: 'in_review', assignedToUserId: null });
    const revOther = thread({ id: 'rev-3', operationalStatus: 'in_review', assignedToUserId: 'u-other' });
    const analystNeed = thread({ id: 'an-1', operationalStatus: 'needs_input', createdByUserId: 'u-an' });
    const quick = thread({ id: 'q-1', processKind: 'quick_lookup', operationalStatus: 'processing' });
    const sealed = thread({ id: 'ok-1', operationalStatus: 'approved', assignedToUserId: 'u-rev' });
    const withDossier = thread({
      id: 'dos-1',
      messages: [
        {
          id: 'a1',
          role: 'assistant',
          text: '',
          createdAt: '',
          jurisdictionId: 've-seniat',
          envelope: {
            assistantMessage: 'ok',
            classificationStatus: 'classified',
            inlineComponents: [],
            canvasComponents: [
              {
                type: 'dossier',
                id: 'd1',
                title: 'D',
                hsCode: '8504.40.90.00',
                officialDescription: 'Conv',
                jurisdictionName: 'VE',
                rgiSteps: [],
                legalNotes: [],
                technicalSpecs: [],
                permits: [],
              },
            ],
          },
        },
      ],
    });

    const list = [revMine, revPool, revOther, analystNeed, quick, sealed, withDossier];
    expect(computeMyQueueThreads(list, { role: 'REVIEWER', currentUserId: 'u-rev' }).map((t) => t.id)).toEqual(['rev-1', 'rev-2']);
    expect(computeMyQueueThreads(list, { role: 'ANALYST', currentUserId: 'u-an' }).map((t) => t.id)).toEqual(['an-1', 'dos-1']);
    expect(computeMyQueueThreads(list, { role: 'OWNER', currentUserId: 'u-own' }).map((t) => t.id)).toEqual(['rev-1', 'rev-2', 'rev-3', 'an-1']);

    expect(threadHasDossier(revMine)).toBe(false);
    expect(threadHasDossier(withDossier)).toBe(true);
  });
});
