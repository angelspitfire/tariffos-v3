import { describe, expect, it } from 'vitest';
import type {
  A2UIBatchManifestComponent,
  A2UICalculatorComponent,
  A2UIComparisonCandidate,
  A2UIComparisonComponent,
  A2UIDossierComponent,
  A2UIMerceologicalSheet,
  SkuPrecedent,
} from '@tariffos/shared-types';
import {
  createInitialWorkspaceSessionState,
  workspaceSessionReducer,
} from '../workspace-session-store';
import {
  selectActiveThread,
  selectActorName,
  selectJurisdiction,
} from '../workspace-session-selectors';
import type { WorkspaceMessage, WorkspaceThread } from '../types';

function makeDossier(hsCode: string, desc: string): A2UIDossierComponent {
  return {
    type: 'dossier',
    id: `dos-${hsCode}`,
    title: 'Dictamen Técnico',
    hsCode,
    officialDescription: desc,
    jurisdictionName: 'Venezuela (SENIAT)',
    confidenceLevel: 'Medio',
    confidencePct: 78,
    confidenceReason: 'RGI 1 inicial',
    rgiSteps: [],
    legalNotes: [],
    technicalSpecs: [],
    permits: [],
    reviewStatus: 'draft_ai',
  };
}

function makeComparison(primaryHs: string, altHs: string): A2UIComparisonComponent {
  return {
    type: 'comparison',
    id: 'cmp-1',
    title: 'Comparador',
    candidates: [
      {
        hsCode: primaryHs,
        title: 'Primaria',
        adValoremPercent: 10,
        vatPercent: 16,
        legalRegime: 'Libre',
        rgiRationale: 'RGI 1 inicial',
        pros: 'A',
        cons: 'B',
        recommended: true,
        confidencePct: 78,
        confidenceLabel: 'Medio',
      },
      {
        hsCode: altHs,
        title: 'Alternativa específica',
        adValoremPercent: 14,
        vatPercent: 16,
        legalRegime: 'RL-20',
        rgiRationale: 'RGI 3a más específica',
        pros: 'Exacto',
        cons: 'Arancel 14%',
        recommended: false,
        confidencePct: 92,
        confidenceLabel: 'Alto',
      },
    ],
  };
}

function makeCalculator(hsCode: string): A2UICalculatorComponent {
  return {
    type: 'calculator',
    id: 'calc-1',
    title: 'Calculadora',
    hsCode,
    adValoremPercent: 10,
    vatPercent: 16,
    customsServiceFeePercent: 1,
    currencyCode: 'USD',
    localCurrencyCode: 'VES',
    suggestedExchangeRate: 46.5,
    exemptionAvailable: false,
  };
}

function makeBatchMsg(): WorkspaceMessage {
  const batch: A2UIBatchManifestComponent = {
    type: 'batch_manifest',
    id: 'batch-1',
    title: 'Lote',
    currencyCode: 'USD',
    items: [
      {
        lineNumber: 1,
        skuOrRef: 'SKU-1',
        description: 'Válvula solenoide',
        sourceDoc: 'inv.xlsx',
        quantityText: '4 u',
        fobValue: 400,
        currencyCode: 'USD',
        hsCode: '8481.80.10.00',
        adValoremPercent: 10,
        vatPercent: 16,
        legalRegime: 'Libre',
        status: 'needs_review',
      },
    ],
  };
  return {
    id: 'msg-batch-1',
    role: 'assistant',
    text: 'Lote',
    createdAt: '2026-12-03T10:00:00.000Z',
    jurisdictionId: 've-seniat',
    envelope: {
      assistantMessage: 'Lote',
      classificationStatus: 'classified',
      inlineComponents: [],
      canvasComponents: [batch],
    },
  };
}

function makeThread(id: string, messages: WorkspaceMessage[], updatedAt = '2026-12-03T10:00:00.000Z'): WorkspaceThread {
  return {
    id,
    title: `Proceso ${id}`,
    jurisdictionId: 've-seniat',
    status: 'regular',
    messagesLoaded: true,
    messages,
    createdAt: updatedAt,
    updatedAt,
  };
}

describe('workspaceSessionReducer (headless store)', () => {
  it('applies candidate adoption atomically to both persisted thread and overlay, surviving Eve re-sync', () => {
    const rawMsg: WorkspaceMessage = {
      id: 'msg-1',
      role: 'assistant',
      text: 'Dictamen comparativo',
      createdAt: '2026-12-03T10:00:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Listo',
        classificationStatus: 'classified',
        inlineComponents: [],
        canvasComponents: [
          makeDossier('8504.40.90.00', 'Convertidor base'),
          makeComparison('8504.40.90.00', '8504.40.10.00'),
          makeCalculator('8504.40.90.00'),
        ],
      },
    };
    const altCandidate: A2UIComparisonCandidate = {
      hsCode: '8504.40.10.00',
      title: 'Alternativa específica',
      adValoremPercent: 14,
      vatPercent: 16,
      legalRegime: 'RL-20',
      rgiRationale: 'RGI 3a más específica',
      pros: 'Exacto',
      cons: 'Arancel 14%',
      recommended: false,
      confidencePct: 92,
      confidenceLabel: 'Alto',
    };

    let state = createInitialWorkspaceSessionState();
    state = workspaceSessionReducer(state, {
      type: 'UPSERT_THREAD',
      thread: makeThread('thr-1', [rawMsg]),
    });
    state = workspaceSessionReducer(state, { type: 'SET_ACTIVE_THREAD', threadId: 'thr-1' });
    state = workspaceSessionReducer(state, {
      type: 'ADOPT_CANDIDATE',
      threadId: 'thr-1',
      targetMessageId: 'msg-1',
      candidate: altCandidate,
    });

    expect(state.overlay['thr-1']?.['msg-1']?.dossier?.adoptedCandidate?.hsCode).toBe('8504.40.10.00');
    const activeAfterAdopt = selectActiveThread(state);
    expect(activeAfterAdopt?.messages[0]?.envelope?.canvasComponents.find((c) => c.type === 'dossier')).toMatchObject({
      hsCode: '8504.40.10.00',
      officialDescription: 'Alternativa específica',
    });

    state = workspaceSessionReducer(state, {
      type: 'SYNC_CHAT_MESSAGES',
      threadId: 'thr-1',
      synced: [rawMsg],
      jurisdictionId: 've-seniat',
    });

    const syncedDossier = selectActiveThread(state)?.messages[0]?.envelope?.canvasComponents.find((c) => c.type === 'dossier');
    expect(syncedDossier).toMatchObject({
      hsCode: '8504.40.10.00',
      officialDescription: 'Alternativa específica',
    });
  });

  it('seals dossier, edits merceological sheet, and confirms batch item atomically in threads and overlay', () => {
    const rawMsg: WorkspaceMessage = {
      id: 'msg-1',
      role: 'assistant',
      text: 'Dictamen',
      createdAt: '2026-12-03T10:00:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Listo',
        classificationStatus: 'classified',
        inlineComponents: [],
        canvasComponents: [makeDossier('8504.40.90.00', 'Convertidor')],
      },
    };
    const sheet: A2UIMerceologicalSheet = {
      id: 's-1',
      productName: 'Convertidor',
      summary: 'Actualizado',
      attributes: [
        {
          key: 'naturaleza_materia',
          label: 'Material',
          category: 'morphological',
          value: 'Aluminio IP65',
          provenance: 'user_input',
          weight: 20,
          critical: true,
        },
      ],
      missingCriticalKeys: [],
      missingCriticalLabels: [],
      webSearchTriggered: false,
      webSearchReason: 'n/a',
      confidenceBreakdown: { baseScore: 95, penaltyPoints: 0, finalScore: 95, level: 'Alto', penalties: [] },
      confirmedByUser: true,
    };

    let state = createInitialWorkspaceSessionState();
    state = workspaceSessionReducer(state, {
      type: 'UPSERT_THREAD',
      thread: makeThread('thr-1', [rawMsg, makeBatchMsg()]),
    });

    state = workspaceSessionReducer(state, {
      type: 'UPDATE_DOSSIER_SHEET',
      threadId: 'thr-1',
      targetMessageId: 'msg-1',
      sheet,
    });
    state = workspaceSessionReducer(state, {
      type: 'SEAL_DOSSIER',
      threadId: 'thr-1',
      targetMessageId: 'msg-1',
      approvalMeta: { status: 'approved', updatedAt: '2026-12-03T10:05:00.000Z', approvedBy: 'Ana' },
      actorName: 'Ana',
      actorUserId: 'usr-1',
    });
    state = workspaceSessionReducer(state, {
      type: 'CONFIRM_BATCH_ITEM',
      threadId: 'thr-1',
      targetMessageId: 'msg-batch-1',
      lineNumber: 1,
      confirmation: {
        hsCode: '8481.80.99.00',
        adValoremPercent: 14,
        legalRegime: 'RL-2',
        answers: { pressure: '12bar' },
      },
    });

    expect(state.overlay['thr-1']?.['msg-1']?.dossier?.reviewStatus).toBe('approved');
    expect(state.overlay['thr-1']?.['msg-1']?.dossier?.merceologicalSheet?.attributes[0]?.value).toBe('Aluminio IP65');
    expect(state.overlay['thr-1']?.['msg-batch-1']?.batchItems?.[1]?.hsCode).toBe('8481.80.99.00');
  });

  it('handles cloud hydration preserving active unsaved thread, plus thread/sku undo and selectors', () => {
    const localUnsaved = makeThread('thr-local', [], '2026-12-03T12:00:00.000Z');
    const cloudThread = makeThread('thr-cloud', [], '2026-12-03T11:00:00.000Z');
    const sku: SkuPrecedent = {
      id: 'sku-1',
      sku: 'SKU-850440',
      normalizedSku: 'SKU-850440',
      title: 'Inversor',
      description: 'Inversor',
      hsCode: '8504.40.90.00',
      jurisdictionId: 've-seniat',
      adValoremPercent: 10,
      vatPercent: 16,
      legalRegime: 'Libre',
      approvedBy: 'Ana',
      reviewStatus: 'approved',
      usageCount: 1,
      createdAt: '2026-12-03T10:00:00.000Z',
      updatedAt: '2026-12-03T10:00:00.000Z',
    };

    let state = createInitialWorkspaceSessionState();
    state = workspaceSessionReducer(state, { type: 'UPSERT_THREAD', thread: localUnsaved });
    state = workspaceSessionReducer(state, { type: 'SET_ACTIVE_THREAD', threadId: 'thr-local' });
    state = workspaceSessionReducer(state, { type: 'HYDRATE_CLOUD_THREADS', threads: [cloudThread] });

    expect(state.threadsLoading).toBe(false);
    expect(state.threads.map((t) => t.id)).toEqual(['thr-local', 'thr-cloud']);
    expect(state.activeThreadId).toBe('thr-local');

    state = workspaceSessionReducer(state, { type: 'SAVE_SKU', precedent: sku });
    state = workspaceSessionReducer(state, { type: 'REMOVE_SKU', id: 'sku-1' });
    expect(state.skuPrecedents).toHaveLength(0);
    state = workspaceSessionReducer(state, { type: 'RESTORE_SKU', precedent: sku });
    expect(state.skuPrecedents).toHaveLength(1);

    expect(selectJurisdiction(state).id).toBe('ve-seniat');
    expect(selectActorName(state.profile, { userId: 'u-1', fullName: 'Carlos Broker' })).toBe('Carlos Broker');
  });
});
