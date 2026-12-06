// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { FollowUpChips } from './FollowUpChips';

describe('FollowUpChips deduplication', () => {
  it('omits Unidad Funcional and Clasificar equipo principal chips when the assistant already answered them with an HS code', () => {
    const message: WorkspaceMessage = {
      id: 'm-fu-1',
      role: 'assistant',
      text: 'Su transformador no aplica como Unidad Funcional bajo la Nota 4 de la Sección XVI, y no requiere despacho fraccionado. Es una sola máquina completa que clasifica bajo 8504.22.00.00.',
      createdAt: '2026-12-03T18:31:00.000Z',
      jurisdictionId: 've-seniat',
    };

    render(<FollowUpChips message={message} onSendPrompt={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /Unidad Funcional/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Clasificar equipo principal/i })).toBeNull();
  });

  it('renders nothing while an active confirm_specs or questionnaire card is waiting for user input', () => {
    const message: WorkspaceMessage = {
      id: 'm-fu-confirm',
      role: 'assistant',
      text: 'Entendido: se trata de un equipo médico de ultrasonido Doppler a color, portátil, para diagnóstico clínico hospitalario. Antes de emitir la clasificación arancelaria, confirma que estas especificaciones son correctas.',
      createdAt: '2026-12-03T19:27:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Confirma especificaciones.',
        classificationStatus: 'needs_details',
        workflowState: 'needs_input',
        inlineComponents: [
          {
            type: 'merceological_sheet',
            id: 'ms-1',
            mode: 'hitl_validation',
            title: 'Confirma las especificaciones del equipo médico',
            sheet: {
              id: 's-1',
              productName: 'Ultrasonido Doppler',
              summary: 'Equipo médico',
              attributes: [],
              missingCriticalKeys: [],
              missingCriticalLabels: [],
              webSearchTriggered: false,
              webSearchReason: 'user',
              confidenceBreakdown: {
                baseScore: 90,
                penaltyPoints: 0,
                finalScore: 90,
                level: 'Alto',
                penalties: [],
              },
              confirmedByUser: false,
            },
          },
        ],
        canvasComponents: [],
      },
    };

    const { container } = render(<FollowUpChips message={message} onSendPrompt={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('replaces redundant "Ver expediente completo" chip with permits audit prompt when VerdictCard is already rendered', () => {
    const onSendPrompt = vi.fn();
    const message: WorkspaceMessage = {
      id: 'm-verdict-dossier',
      role: 'assistant',
      text: 'Clasificado en 8504.40.90.00.',
      createdAt: '2026-12-03T19:30:00.000Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'Clasificado.',
        classificationStatus: 'classified',
        workflowState: 'classified',
        inlineComponents: [
          {
            type: 'verdict',
            id: 'v-1',
            hsCode: '8504.40.90.00',
            description: 'Inversor solar',
            adValoremPercent: 10,
            vatPercent: 16,
            customsFeePercent: 1,
            legalRegimeCode: 'RL-1',
            legalRegimeSummary: 'Libre',
            confidenceLabel: 'Alto (95%)',
            rgiApplied: ['RGI 1'],
          },
        ],
        canvasComponents: [
          {
            type: 'dossier',
            id: 'd-1',
            title: 'Dictamen',
            hsCode: '8504.40.90.00',
            officialDescription: 'Inversor solar',
            jurisdictionName: 'Venezuela',
            rgiSteps: [],
            legalNotes: [],
            technicalSpecs: [],
            permits: [],
          },
        ],
      },
    };

    render(<FollowUpChips message={message} onSendPrompt={onSendPrompt} onOpenTab={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Ver expediente completo/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Verificar permisos y recaudos previos/i })).toBeInTheDocument();
  });
});
