// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { CanvasActionsProvider, type CanvasActionsContextValue } from '../context/CanvasActionsContext';
import { ThreadInlineCards, type InlineCardActions } from './ThreadInlineCards';

const noopActions: InlineCardActions = {
  onOpenCanvasTab: vi.fn(),
  onExportPdf: vi.fn(),
  onSaveSku: vi.fn(),
  onSubmitSheet: vi.fn(),
  onAcceptTentative: vi.fn(),
  onSubmitQuestionnaire: vi.fn(),
  onSelectDisambiguation: vi.fn(),
};

describe('ThreadInlineCards clarify-first guardrail', () => {
  it('hides premature VerdictCard and LegalNoticeCard when an active questionnaire is gathering missing specs', () => {
    const message: WorkspaceMessage = {
      id: 'm-clarify-1',
      role: 'assistant',
      text: 'Antes de clasificar, confirmemos estos datos clave.',
      createdAt: '2026-12-03T18:00:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Antes de clasificar, confirmemos estos datos clave.',
        classificationStatus: 'needs_details',
        workflowState: 'needs_input',
        inlineComponents: [
          {
            type: 'verdict',
            id: 'v-premature',
            hsCode: '8504.33.00.00',
            description: 'Transformador preliminar',
            adValoremPercent: 14,
            vatPercent: 16,
            customsFeePercent: 1,
            legalRegimeCode: 'RL-1',
            legalRegimeSummary: 'Sin permiso',
            confidenceLabel: 'Medio (60%)',
            rgiApplied: ['RGI 1'],
          },
          {
            type: 'legal_notice',
            id: 'ln-premature',
            authority: 'SENIAT',
            title: 'Régimen RL-1',
            severity: 'info',
            summary: 'Nota preliminar',
            requiredPermits: [],
          },
          {
            type: 'questionnaire',
            id: 'q-1',
            title: 'Afinemos un par de detalles',
            fields: [
              {
                id: 'dielectric',
                label: '¿Tipo de dieléctrico?',
                fieldType: 'select',
                options: ['Aceite (líquido)', 'Resina seca'],
              },
            ],
          },
        ],
        canvasComponents: [],
      },
    };

    render(<ThreadInlineCards message={message} actions={noopActions} />);

    expect(screen.getByText('Afinemos un par de detalles')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aceite (líquido)' })).toBeInTheDocument();
    expect(screen.queryByText('8504.33.00.00')).toBeNull();
    expect(screen.queryByText(/Nota preliminar/i)).toBeNull();
  });

  it('renders VerdictCard normally once classification is settled without an active interrogation card', () => {
    const message: WorkspaceMessage = {
      id: 'm-classified-1',
      role: 'assistant',
      text: 'Clasificación confirmada.',
      createdAt: '2026-12-03T18:05:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Clasificación confirmada.',
        classificationStatus: 'classified',
        workflowState: 'classified',
        inlineComponents: [
          {
            type: 'verdict',
            id: 'v-final',
            hsCode: '8504.21.00.00',
            description: 'Transformadores de dieléctrico líquido <= 650 kVA',
            adValoremPercent: 14,
            vatPercent: 16,
            customsFeePercent: 1,
            legalRegimeCode: 'RL-1',
            legalRegimeSummary: 'Sin permiso',
            confidenceLabel: 'Alto (95%)',
            rgiApplied: ['RGI 1', 'RGI 6'],
          },
        ],
        canvasComponents: [],
      },
    };

    render(<ThreadInlineCards message={message} actions={noopActions} />);
    expect(screen.getByText('8504.21.00.00')).toBeInTheDocument();
  });

  it('seals questionnaire, disambiguation, and hitl_validation sheet cards into read-only pills when isHistorical is true', () => {
    const message: WorkspaceMessage = {
      id: 'm-hist-1',
      role: 'assistant',
      text: 'Preguntas ya respondidas en el historial.',
      createdAt: '2026-12-03T18:01:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Preguntas ya respondidas en el historial.',
        classificationStatus: 'needs_details',
        workflowState: 'needs_input',
        inlineComponents: [
          {
            type: 'questionnaire',
            id: 'q-hist',
            title: 'Tipo de dieléctrico',
            fields: [
              {
                id: 'dielectric',
                label: 'Aislamiento',
                fieldType: 'select',
                options: ['Aceite', 'Seco'],
              },
            ],
          },
          {
            type: 'disambiguation',
            id: 'd-hist',
            question: 'Configuración del equipo',
            options: [{ id: 'o1', label: 'Opción A', technicalDetail: 'Detalle A' }],
          },
          {
            type: 'merceological_sheet',
            id: 'ms-hist',
            mode: 'hitl_validation',
            title: 'Supuestos del transformador',
            sheet: {
              id: 's-hist',
              productName: 'Transformador 500 kVA',
              summary: 'Transformador trifásico',
              attributes: [
                {
                  key: 'funcion_uso',
                  label: 'Función',
                  category: 'functional',
                  value: 'Distribución eléctrica',
                  provenance: 'web_search',
                  weight: 20,
                  critical: true,
                },
              ],
              missingCriticalKeys: [],
              missingCriticalLabels: [],
              webSearchTriggered: true,
              webSearchReason: 'specs',
              confidenceBreakdown: {
                baseScore: 90,
                penaltyPoints: 0,
                finalScore: 90,
                level: 'Alto',
                penalties: [],
              },
            },
          },
        ],
        canvasComponents: [],
      },
    };

    render(<ThreadInlineCards message={message} actions={noopActions} isHistorical />);

    expect(screen.getByText(/Datos confirmados/i)).toBeInTheDocument();
    expect(screen.getByText(/Tipo de dieléctrico/i)).toBeInTheDocument();
    expect(screen.getByText(/Selección registrada/i)).toBeInTheDocument();
    expect(screen.getByText(/Ficha confirmada/i)).toBeInTheDocument();

    expect(screen.queryByRole('button', { name: 'Aceite' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Opción A/i })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('shows batch triage semaphore and "Resolver N pendientes" CTA on DocumentSummaryCard when batch_manifest has pending items', () => {
    const message: WorkspaceMessage = {
      id: 'm-batch-sem-1',
      role: 'assistant',
      text: 'Lote procesado con 2 ítems por aclarar.',
      createdAt: '2026-12-03T18:42:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Lote procesado.',
        classificationStatus: 'classified',
        workflowState: 'classified',
        inlineComponents: [
          {
            type: 'document_summary',
            id: 'doc-sem-1',
            docTypesDetected: ['Factura Comercial'],
            documentReference: 'INV-2026-88',
            itemsCount: 3,
            isBatch: true,
          },
        ],
        canvasComponents: [
          {
            type: 'batch_manifest',
            id: 'bm-1',
            title: 'Lote INV-2026-88',
            currencyCode: 'USD',
            items: [
              {
                lineNumber: 1,
                sourceDoc: 'INV-2026-88',
                description: 'Panel solar 550W',
                quantityText: '10 u',
                fobValue: 1000,
                currencyCode: 'USD',
                hsCode: '8541.43.00.00',
                adValoremPercent: 0,
                vatPercent: 16,
                legalRegime: 'RL-1',
                status: 'classified',
              },
              {
                lineNumber: 2,
                sourceDoc: 'INV-2026-88',
                description: 'Motor eléctrico',
                quantityText: '2 u',
                fobValue: 600,
                currencyCode: 'USD',
                hsCode: '8501.52.10.00',
                adValoremPercent: 14,
                vatPercent: 16,
                legalRegime: 'RL-1',
                status: 'needs_review',
              },
              {
                lineNumber: 3,
                sourceDoc: 'INV-2026-88',
                description: 'Transformador',
                quantityText: '1 u',
                fobValue: 900,
                currencyCode: 'USD',
                hsCode: '8504.22.00.00',
                adValoremPercent: 14,
                vatPercent: 16,
                legalRegime: 'RL-20',
                status: 'needs_review',
              },
            ],
          },
        ],
      },
    };

    render(<ThreadInlineCards message={message} actions={noopActions} />);

    expect(screen.getByText(/1 listo/i)).toBeInTheDocument();
    expect(screen.getByText(/2 requieren aclaración/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resolver 2 pendientes/i })).toBeInTheDocument();
  });

  it('collapses standalone info legal_notice without mandatory permits and expands mandatory warning permits even alongside verdict', () => {
    const standaloneInfoMsg: WorkspaceMessage = {
      id: 'm-ln-info',
      role: 'assistant',
      text: 'Aviso informativo.',
      createdAt: '2026-12-03T18:10:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Aviso informativo.',
        classificationStatus: 'classified',
        workflowState: 'classified',
        inlineComponents: [
          {
            type: 'legal_notice',
            id: 'ln-info-only',
            authority: 'SENIAT',
            title: 'Nota informativa arancelaria',
            severity: 'info',
            summary: 'Sin permisos previos obligatorios.',
            requiredPermits: [],
          },
        ],
        canvasComponents: [],
      },
    };

    const { rerender } = render(<ThreadInlineCards message={standaloneInfoMsg} actions={noopActions} />);
    expect(screen.getByRole('button', { name: /Nota informativa arancelaria/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    const mandatoryAlongsideVerdictMsg: WorkspaceMessage = {
      id: 'm-ln-mandatory',
      role: 'assistant',
      text: 'Clasificación con permiso obligatorio.',
      createdAt: '2026-12-03T18:12:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Clasificación con permiso obligatorio.',
        classificationStatus: 'classified',
        workflowState: 'classified',
        inlineComponents: [
          {
            type: 'verdict',
            id: 'v-mandatory',
            hsCode: '3004.90.29.00',
            description: 'Medicamentos dosificados',
            adValoremPercent: 2,
            vatPercent: 0,
            customsFeePercent: 1,
            legalRegimeCode: 'RL-3',
            legalRegimeSummary: 'Requiere Registro Sanitario MPPS',
            confidenceLabel: 'Alto (96%)',
            rgiApplied: ['RGI 1', 'RGI 6'],
          },
          {
            type: 'legal_notice',
            id: 'ln-warn-mandatory',
            authority: 'MPPS / SACS',
            title: 'Autorización sanitaria obligatoria',
            severity: 'warning',
            summary: 'Requiere permiso previo vigente antes del embarque.',
            requiredPermits: [
              {
                code: 'RL-3',
                name: 'Permiso Sanitario MPPS',
                organism: 'MPPS',
                mandatory: true,
              },
            ],
          },
        ],
        canvasComponents: [],
      },
    };

    rerender(<ThreadInlineCards message={mandatoryAlongsideVerdictMsg} actions={noopActions} />);
    expect(screen.getByText('Autorización sanitaria obligatoria')).toBeInTheDocument();
    expect(screen.getByText(/Permiso Sanitario MPPS/i)).toBeInTheDocument();
  });

  it('computes canvasOpen from viewport size and mobilePane so VerdictCard shows Ver Dictamen on narrow chat pane', () => {
    const verdictMessage: WorkspaceMessage = {
      id: 'm-viewport-1',
      role: 'assistant',
      text: 'Clasificación lista.',
      createdAt: '2026-12-03T18:05:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Clasificación lista.',
        classificationStatus: 'classified',
        workflowState: 'classified',
        inlineComponents: [
          {
            type: 'verdict',
            id: 'v-vp',
            hsCode: '8504.21.00.00',
            description: 'Transformadores de dieléctrico líquido',
            adValoremPercent: 14,
            vatPercent: 16,
            customsFeePercent: 1,
            legalRegimeCode: 'RL-1',
            legalRegimeSummary: 'Sin permiso',
            confidenceLabel: 'Alto (95%)',
            rgiApplied: ['RGI 1', 'RGI 6'],
          },
        ],
        canvasComponents: [],
      },
    };
    const actions: InlineCardActions = {
      ...noopActions,
      canSeal: true,
      clientRef: null,
      onChangeClientRef: vi.fn(),
      onSealAndExport: vi.fn(),
    };

    const renderWithCanvas = (ctx: Partial<CanvasActionsContextValue>) =>
      render(
        <CanvasActionsProvider value={ctx as CanvasActionsContextValue}>
          <ThreadInlineCards message={verdictMessage} actions={actions} />
        </CanvasActionsProvider>,
      );

    // Wide screen: showCanvas && hasCanvas -> canvasOpen = true
    const { unmount } = renderWithCanvas({
      showCanvas: true,
      hasCanvas: true,
      isDesktopLg: true,
      mobilePane: 'chat',
    });
    expect(screen.queryByRole('button', { name: /Ver Dictamen/i })).toBeNull();
    expect(screen.queryByText('¿Sello este dictamen?')).toBeNull();
    unmount();

    // Narrow screen on chat pane: canvasOpen = false -> Ver Dictamen & client chip stay visible
    const { unmount: unmountNarrowChat } = renderWithCanvas({
      showCanvas: true,
      hasCanvas: true,
      isDesktopLg: false,
      mobilePane: 'chat',
    });
    expect(screen.getByRole('button', { name: /Ver Dictamen/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cliente o referencia en la propuesta' })).toBeInTheDocument();
    expect(screen.getByText('¿Sello este dictamen?')).toBeInTheDocument();
    unmountNarrowChat();

    // Narrow screen on canvas pane: canvasOpen = true
    renderWithCanvas({
      showCanvas: true,
      hasCanvas: true,
      isDesktopLg: false,
      mobilePane: 'canvas',
    });
    expect(screen.queryByRole('button', { name: /Ver Dictamen/i })).toBeNull();
    expect(screen.queryByText('¿Sello este dictamen?')).toBeNull();
  });
});
