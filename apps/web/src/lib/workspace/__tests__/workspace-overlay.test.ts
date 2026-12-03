import { describe, expect, it } from 'vitest';
import type {
  A2UIBatchManifestComponent,
  A2UICalculatorComponent,
  A2UIComparisonCandidate,
  A2UIComparisonComponent,
  A2UIDossierComponent,
  A2UIEnvelope,
  A2UIMerceologicalSheet,
} from '@tariffos/shared-types';
import {
  applyOverlayToEnvelope,
  extractOverlayFromThread,
  recordBatchItemConfirmationInOverlay,
  recordCandidateAdoptionInOverlay,
  recordDossierReviewRequestInOverlay,
  recordDossierSealInOverlay,
  recordDossierSheetEditInOverlay,
  type WorkspaceOverlayState,
} from '../workspace-overlay';
import { mergeSyncedMessagesIntoThread } from '../thread-mutations';
import type { WorkspaceMessage, WorkspaceThread } from '../types';

function makeSheet(productName: string, materialValue: string): A2UIMerceologicalSheet {
  return {
    id: 'sheet-1',
    productName,
    summary: `Ficha ${productName}`,
    attributes: [
      {
        key: 'naturaleza_materia',
        label: 'Naturaleza de la materia',
        category: 'morphological',
        value: materialValue,
        provenance: 'user_input',
        weight: 20,
        critical: true,
      },
      {
        key: 'funcion_uso',
        label: 'Función y uso',
        category: 'functional',
        value: 'Uso industrial continuo',
        provenance: 'user_input',
        weight: 20,
        critical: true,
      },
    ],
    missingCriticalKeys: [],
    missingCriticalLabels: [],
    webSearchTriggered: false,
    webSearchReason: 'n/a',
    confidenceBreakdown: {
      baseScore: 95,
      penaltyPoints: 0,
      finalScore: 95,
      level: 'Alto',
      penalties: [],
    },
    confirmedByUser: true,
  };
}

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
    confidenceReason: 'Base',
    rgiSteps: [],
    legalNotes: [],
    technicalSpecs: [{ key: 'Naturaleza de la materia', value: 'Valor inicial' }],
    permits: [],
    reviewStatus: 'draft_ai',
    merceologicalSheet: makeSheet(desc, 'Valor inicial'),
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
        title: 'Candidata 1',
        adValoremPercent: 10,
        vatPercent: 16,
        legalRegime: 'Libre',
        rgiRationale: 'RGI 1',
        pros: 'Pros 1',
        cons: 'Cons 1',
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
        pros: 'Coincidencia técnica exacta',
        cons: 'Mayor arancel',
        recommended: false,
        confidencePct: 91,
        confidenceLabel: 'Alto',
      },
    ],
  };
}

function makeCalculator(hsCode: string): A2UICalculatorComponent {
  return {
    type: 'calculator',
    id: 'calc-1',
    title: 'Calculadora CIF',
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

function makeBatchManifest(): A2UIBatchManifestComponent {
  return {
    type: 'batch_manifest',
    id: 'batch-1',
    title: 'Manifiesto de Lote',
    currencyCode: 'USD',
    items: [
      {
        lineNumber: 1,
        skuOrRef: 'SKU-1',
        description: 'Bomba hidráulica trifásica',
        sourceDoc: 'factura.xlsx',
        quantityText: '2 u',
        fobValue: 1800,
        currencyCode: 'USD',
        hsCode: '8413.70.10.00',
        adValoremPercent: 14,
        vatPercent: 16,
        legalRegime: 'Libre',
        status: 'needs_review',
        merceologicalSheet: makeSheet('Bomba', 'Pendiente'),
      },
    ],
  };
}

function makeEnvelope(canvasComponents: A2UIEnvelope['canvasComponents']): A2UIEnvelope {
  return {
    assistantMessage: 'Clasificación generada.',
    classificationStatus: 'classified',
    inlineComponents: [],
    canvasComponents,
  };
}

describe('workspace operator overlay (ADR §3.4)', () => {
  it('isolates dossier sealing to the targeted messageId in a multi-dossier thread', () => {
    const msg1: WorkspaceMessage = {
      id: 'msg-1',
      role: 'assistant',
      text: 'Dictamen 1',
      createdAt: '2026-12-02T10:00:00Z',
      jurisdictionId: 've-seniat',
      envelope: makeEnvelope([makeDossier('8504.40.90.00', 'Inversor solar')]),
    };
    const msg2: WorkspaceMessage = {
      id: 'msg-2',
      role: 'assistant',
      text: 'Dictamen 2',
      createdAt: '2026-12-02T10:01:00Z',
      jurisdictionId: 've-seniat',
      envelope: makeEnvelope([makeDossier('8471.30.00.00', 'Computador portátil')]),
    };

    const overlay: WorkspaceOverlayState = recordDossierSealInOverlay({}, 'thr-1', 'msg-1', {
      status: 'approved',
      updatedAt: '2026-12-02T10:05:00Z',
      approvedBy: 'María Broker',
      brokerLicense: 'SENIAT-991',
    });

    const projected1 = applyOverlayToEnvelope(msg1.envelope!, overlay['thr-1']?.['msg-1']);
    const projected2 = applyOverlayToEnvelope(msg2.envelope!, overlay['thr-1']?.['msg-2']);

    expect(projected1.canvasComponents[0]).toMatchObject({
      hsCode: '8504.40.90.00',
      reviewStatus: 'approved',
      approvalMeta: { approvedBy: 'María Broker', brokerLicense: 'SENIAT-991' },
    });
    expect(projected2.canvasComponents[0]).toMatchObject({
      hsCode: '8471.30.00.00',
      reviewStatus: 'draft_ai',
    });
  });

  it('preserves dossier seal AND edited 7-field MerceologicalSheetCard across subsequent Eve sync turns', () => {
    const rawMsg1: WorkspaceMessage = {
      id: 'msg-1',
      role: 'assistant',
      text: 'Dictamen 1',
      createdAt: '2026-12-02T10:00:00Z',
      jurisdictionId: 've-seniat',
      envelope: makeEnvelope([makeDossier('8504.40.90.00', 'Inversor solar')]),
    };
    const nextTurnMsg3: WorkspaceMessage = {
      id: 'msg-3',
      role: 'assistant',
      text: 'Explicación adicional de Eve',
      createdAt: '2026-12-02T10:06:00Z',
      jurisdictionId: 've-seniat',
    };

    const editedSheet = makeSheet('Inversor solar', 'Aleación de aluminio anodizado IP65');
    let overlay = recordDossierSealInOverlay({}, 'thr-1', 'msg-1', {
      status: 'approved',
      updatedAt: '2026-12-02T10:03:00Z',
      approvedBy: 'Carlos Broker',
      brokerLicense: 'SENIAT-42',
    });
    overlay = recordDossierSheetEditInOverlay(overlay, 'thr-1', 'msg-1', editedSheet);

    const existingThread: WorkspaceThread = {
      id: 'thr-1',
      title: 'Inversor solar',
      jurisdictionId: 've-seniat',
      status: 'regular',
      eveSessionId: 'eve-1',
      messages: [
        {
          ...rawMsg1,
          envelope: applyOverlayToEnvelope(rawMsg1.envelope!, overlay['thr-1']?.['msg-1']),
        },
      ],
      createdAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T10:03:00Z',
    };

    // Simulate Eve re-emitting raw unapproved msg-1 alongside new turn msg-3
    const synced = mergeSyncedMessagesIntoThread(
      existingThread,
      'thr-1',
      [rawMsg1, nextTurnMsg3],
      've-seniat',
      undefined,
      overlay['thr-1'],
    );

    expect(synced.messages).toHaveLength(2);
    const mergedDossier = synced.messages[0]?.envelope?.canvasComponents.find((c) => c.type === 'dossier');
    expect(mergedDossier).toMatchObject({
      reviewStatus: 'approved',
      approvalMeta: { approvedBy: 'Carlos Broker', brokerLicense: 'SENIAT-42' },
    });
    expect(mergedDossier?.type === 'dossier' && mergedDossier.merceologicalSheet?.attributes[0]?.value).toBe(
      'Aleación de aluminio anodizado IP65',
    );
    expect(synced.messages[1]?.id).toBe('msg-3');
  });

  it('records candidate adoption on dossier, comparison, and calculator and survives Eve sync', () => {
    const rawMsg: WorkspaceMessage = {
      id: 'msg-1',
      role: 'assistant',
      text: 'Dictamen comparativo',
      createdAt: '2026-12-02T10:00:00Z',
      jurisdictionId: 've-seniat',
      envelope: makeEnvelope([
        makeDossier('8504.40.90.00', 'Convertidor genérico'),
        makeComparison('8504.40.90.00', '8504.40.10.00'),
        makeCalculator('8504.40.90.00'),
      ]),
    };
    const alt: A2UIComparisonCandidate = {
      hsCode: '8504.40.10.00',
      title: 'Fuentes de alimentación estabilizadas',
      adValoremPercent: 14,
      vatPercent: 16,
      legalRegime: 'RL-20',
      rgiRationale: 'RGI 3a más específica',
      pros: 'Exacto',
      cons: 'Arancel 14%',
      recommended: false,
      confidencePct: 91,
      confidenceLabel: 'Alto',
    };

    const overlay = recordCandidateAdoptionInOverlay({}, 'thr-1', 'msg-1', alt);
    const projected = applyOverlayToEnvelope(rawMsg.envelope!, overlay['thr-1']?.['msg-1']);

    expect(projected.canvasComponents.find((c) => c.type === 'dossier')).toMatchObject({
      hsCode: '8504.40.10.00',
      officialDescription: 'Fuentes de alimentación estabilizadas',
      confidencePct: 91,
      confidenceLevel: 'Alto',
    });
    const comp = projected.canvasComponents.find((c) => c.type === 'comparison');
    expect(comp?.type === 'comparison' && comp.candidates.find((c) => c.hsCode === '8504.40.10.00')?.recommended).toBe(
      true,
    );
    expect(comp?.type === 'comparison' && comp.candidates.find((c) => c.hsCode === '8504.40.90.00')?.recommended).toBe(
      false,
    );
    expect(projected.canvasComponents.find((c) => c.type === 'calculator')).toMatchObject({
      hsCode: '8504.40.10.00',
      adValoremPercent: 14,
      vatPercent: 16,
    });
  });

  it('persists confirmed batch item with edited MerceologicalSheetCard and extracts overlay from reloaded thread', () => {
    const editedItemSheet = makeSheet('Bomba hidráulica trifásica', 'Acero inoxidable AISI 316');
    const msgBatch: WorkspaceMessage = {
      id: 'msg-batch-fil-1',
      role: 'assistant',
      text: 'Lote procesado',
      createdAt: '2026-12-02T10:00:00Z',
      jurisdictionId: 've-seniat',
      envelope: makeEnvelope([makeBatchManifest()]),
    };

    let overlay = recordBatchItemConfirmationInOverlay({}, 'thr-1', 'msg-batch-fil-1', 1, {
      hsCode: '8413.70.90.00',
      adValoremPercent: 16,
      legalRegime: 'RL-5',
      answers: { flow_m3h: '45' },
      merceologicalSheet: editedItemSheet,
    });
    overlay = recordDossierReviewRequestInOverlay(overlay, 'thr-1', 'msg-review');

    const projected = applyOverlayToEnvelope(msgBatch.envelope!, overlay['thr-1']?.['msg-batch-fil-1']);
    const batch = projected.canvasComponents[0];
    expect(batch?.type).toBe('batch_manifest');
    if (batch?.type === 'batch_manifest') {
      expect(batch.items[0]).toMatchObject({
        hsCode: '8413.70.90.00',
        adValoremPercent: 16,
        legalRegime: 'RL-5',
        operatorAnswers: { flow_m3h: '45' },
        status: 'classified',
        workflowItemState: 'classified',
      });
      expect(batch.items[0]?.merceologicalSheet?.attributes[0]?.value).toBe('Acero inoxidable AISI 316');
    }

    const hydratedOverlay = extractOverlayFromThread({
      id: 'thr-1',
      title: 'Lote',
      jurisdictionId: 've-seniat',
      status: 'regular',
      messages: [{ ...msgBatch, envelope: projected }],
      createdAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T10:01:00Z',
    });
    expect(hydratedOverlay['msg-batch-fil-1']?.batchItems?.[1]?.hsCode).toBe('8413.70.90.00');
  });

  it('recovers adoptedCandidate in extractOverlayFromThread so Eve re-sync does not revert an adopted alternative after reload', () => {
    const rawMsg: WorkspaceMessage = {
      id: 'msg-adopt-1',
      role: 'assistant',
      text: 'Dictamen comparativo',
      createdAt: '2026-12-02T10:00:00Z',
      jurisdictionId: 've-seniat',
      envelope: makeEnvelope([
        makeDossier('8504.40.90.00', 'Convertidor genérico'),
        makeComparison('8504.40.90.00', '8504.40.10.00'),
        makeCalculator('8504.40.90.00'),
      ]),
    };
    const alt: A2UIComparisonCandidate = {
      hsCode: '8504.40.10.00',
      title: 'Fuentes de alimentación estabilizadas',
      adValoremPercent: 14,
      vatPercent: 16,
      legalRegime: 'RL-20',
      rgiRationale: 'RGI 3a más específica',
      pros: 'Exacto',
      cons: 'Arancel 14%',
      recommended: false,
      confidencePct: 91,
      confidenceLabel: 'Alto',
    };

    const initialOverlay = recordCandidateAdoptionInOverlay({}, 'thr-1', 'msg-adopt-1', alt);
    const persistedEnvelope = applyOverlayToEnvelope(rawMsg.envelope!, initialOverlay['thr-1']?.['msg-adopt-1']);
    const persistedThread: WorkspaceThread = {
      id: 'thr-1',
      title: 'Convertidor',
      jurisdictionId: 've-seniat',
      status: 'regular',
      messages: [{ ...rawMsg, envelope: persistedEnvelope }],
      createdAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T10:01:00Z',
    };

    const extracted = extractOverlayFromThread(persistedThread);
    expect(extracted['msg-adopt-1']?.dossier?.adoptedCandidate?.hsCode).toBe('8504.40.10.00');

    // Simulate Eve re-emitting raw msg WITHOUT in-memory explicitOverlay (e.g. fresh reload)
    const resynced = mergeSyncedMessagesIntoThread(persistedThread, 'thr-1', [rawMsg], 've-seniat');
    const dossier = resynced.messages[0]?.envelope?.canvasComponents.find((c) => c.type === 'dossier');
    expect(dossier).toMatchObject({
      hsCode: '8504.40.10.00',
      officialDescription: 'Fuentes de alimentación estabilizadas',
    });
  });
});
