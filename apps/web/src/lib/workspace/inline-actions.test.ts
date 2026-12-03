import { describe, expect, it, vi } from 'vitest';
import type { A2UIMerceologicalSheet } from '@tariffos/shared-types';
import { buildWorkspaceInlineActions } from './inline-actions';

describe('buildWorkspaceInlineActions user-bubble formatting', () => {
  it('formats single-field questionnaire answers as clean human text without snake_case keys', () => {
    const onClassify = vi.fn();
    const actions = buildWorkspaceInlineActions({
      onSelectCanvasMessage: vi.fn(),
      onExportPdf: vi.fn(),
      onSaveSku: vi.fn(),
      onClassify,
    });

    actions.onSubmitQuestionnaire({
      tipo_transformador: 'Con dieléctrico líquido (aceite)',
    });

    expect(onClassify).toHaveBeenCalledWith('Con dieléctrico líquido (aceite)');
  });

  it('humanizes multi-field questionnaire keys without snake_case noise', () => {
    const onClassify = vi.fn();
    const actions = buildWorkspaceInlineActions({
      onSelectCanvasMessage: vi.fn(),
      onExportPdf: vi.fn(),
      onSaveSku: vi.fn(),
      onClassify,
    });

    actions.onSubmitQuestionnaire({
      tipo_transformador: 'Aceite',
      pais_origen: 'Estados Unidos',
    });

    expect(onClassify).toHaveBeenCalledWith(
      'Tipo transformador: Aceite · Pais origen: Estados Unidos',
    );
  });

  it('formats confirmed merceological sheets as clean bulleted lines', () => {
    const onClassify = vi.fn();
    const actions = buildWorkspaceInlineActions({
      onSelectCanvasMessage: vi.fn(),
      onExportPdf: vi.fn(),
      onSaveSku: vi.fn(),
      onClassify,
    });

    const sheet: A2UIMerceologicalSheet = {
      id: 's-1',
      productName: 'Transformador eléctrico',
      summary: 'Transformador trifásico',
      attributes: [
        {
          key: 'funcion_uso',
          label: 'Función',
          category: 'functional',
          value: 'Distribución eléctrica',
          provenance: 'user_input',
          weight: 20,
          critical: true,
        },
        {
          key: 'presentacion',
          label: 'Origen',
          category: 'presentation',
          value: 'Estados Unidos',
          provenance: 'user_input',
          weight: 15,
          critical: true,
        },
      ],
      missingCriticalKeys: [],
      missingCriticalLabels: [],
      webSearchTriggered: false,
      webSearchReason: 'user',
      confidenceBreakdown: {
        baseScore: 95,
        penaltyPoints: 0,
        finalScore: 95,
        level: 'Alto',
        penalties: [],
      },
      confirmedByUser: true,
    };

    actions.onSubmitSheet(sheet);

    expect(onClassify).toHaveBeenCalledWith(
      'Ficha confirmada (Transformador eléctrico):\n• Función: Distribución eléctrica\n• Origen: Estados Unidos',
    );
  });
});
