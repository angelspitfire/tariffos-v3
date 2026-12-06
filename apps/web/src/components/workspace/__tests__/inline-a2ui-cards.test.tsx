import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  A2UIDisambiguationComponent,
  A2UIDocumentSummaryComponent,
  A2UILegalNoticeComponent,
  A2UIMerceologicalSheetComponent,
  A2UIQuestionnaireComponent,
  A2UIVerdictComponent,
} from '@tariffos/shared-types';
import { buildDefaultMerceologicalSheet } from '@/lib/workspace/merceological-helpers';
import { VerdictCard } from '../molecules/VerdictCard';
import { StatusPill } from '../atoms/StatusPill';
import { CanvasActionsProvider, type CanvasActionsContextValue } from '../context/CanvasActionsContext';
import { ThreadInlineCards } from '../organisms/ThreadInlineCards';
import { MerceologicalSheetCard } from '../molecules/MerceologicalSheetCard';
import { QuestionnaireCard } from '../molecules/QuestionnaireCard';
import { DisambiguationCard } from '../molecules/DisambiguationCard';
import { LegalNoticeCard } from '../molecules/LegalNoticeCard';
import { DocumentSummaryCard } from '../molecules/DocumentSummaryCard';

const sampleVerdict: A2UIVerdictComponent = {
  type: 'verdict',
  id: 'v-1',
  hsCode: '8504.40.90.00',
  description: 'Inversor cargador solar híbrido 5 kW MPPT',
  adValoremPercent: 10,
  vatPercent: 16,
  customsFeePercent: 1,
  legalRegimeCode: 'R6',
  legalRegimeSummary: 'Certificado SENCAMER aplicable',
  confidenceLabel: 'Alta (94%)',
  rgiApplied: ['RGI 1', 'RGI 6'],
  executiveSummary: [
    {
      title: 'Riesgo de partida 85.01 descartado',
      severity: 'medium',
      risk: 'No es generador rotativo sino convertidor estático.',
      recommendation: 'Adjuntar ficha técnica con curva MPPT.',
    },
  ],
};

describe('Inline A2UI cards', () => {
  it('VerdictCard copies HS code in 1 click, shows 3 tax tiles, collapses executive summary, and triggers actions', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const onOpenDossier = vi.fn();
    const onOpenCalculator = vi.fn();
    const onExportPdf = vi.fn();
    const onSaveSku = vi.fn();
    const onOpenRgi = vi.fn();
    const onSealAndExport = vi.fn();

    render(
      <VerdictCard
        verdict={sampleVerdict}
        canSeal
        onSealAndExport={onSealAndExport}
        onOpenDossier={onOpenDossier}
        onOpenCalculator={onOpenCalculator}
        onExportPdf={onExportPdf}
        onSaveSku={onSaveSku}
        onOpenRgi={onOpenRgi}
      />
    );

    expect(screen.getByText('Ad Valorem')).toBeInTheDocument();
    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.getByText('IVA')).toBeInTheDocument();
    expect(screen.getByText('16%')).toBeInTheDocument();
    expect(screen.getByText('Régimen')).toBeInTheDocument();
    expect(screen.getByText('R6')).toBeInTheDocument();

    // Executive summary collapsed by default
    expect(screen.queryByText(/Riesgo de partida 85\.01 descartado/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Resumen ejecutivo/i }));
    expect(screen.getByText(/Riesgo de partida 85\.01 descartado/)).toBeInTheDocument();

    // 1-click HS copy
    await user.click(screen.getByRole('button', { name: /Copiar código 8504\.40\.90\.00/i }));
    expect(writeText).toHaveBeenCalledWith('8504.40.90.00');
    expect(screen.getByText(/Copiado/i)).toBeInTheDocument();

    // Proposal bar: primary + secondary direct 1-click actions, overflow for tertiary
    await user.click(screen.getByRole('button', { name: /Sellar y exportar/i }));
    await user.click(screen.getByRole('button', { name: /Calcular CIF/i }));
    await user.click(screen.getByRole('button', { name: /Ver Dictamen/i }));
    await user.click(screen.getByRole('button', { name: 'Más acciones' }));
    await user.click(screen.getByRole('menuitem', { name: /Exportar PDF/i }));
    await user.click(screen.getByRole('button', { name: 'Más acciones' }));
    await user.click(screen.getByRole('menuitem', { name: /Guardar SKU/i }));
    await user.click(screen.getByRole('button', { name: 'Más acciones' }));
    await user.click(screen.getByRole('menuitem', { name: /Camino RGI/i }));

    expect(onSealAndExport).toHaveBeenCalledTimes(1);
    expect(onOpenDossier).toHaveBeenCalledTimes(1);
    expect(onOpenCalculator).toHaveBeenCalledTimes(1);
    expect(onExportPdf).toHaveBeenCalledTimes(1);
    expect(onSaveSku).toHaveBeenCalledTimes(1);
    expect(onOpenRgi).toHaveBeenCalledTimes(1);
  });

  it('MerceologicalSheetCard collapses to 1 line in confirmed_summary, shows tentative 1-click bar, and submits on Enter', async () => {
    const user = userEvent.setup();
    const sheet = buildDefaultMerceologicalSheet('Motor eléctrico trifásico', {
      naturaleza_materia: 'Carcasa de hierro',
    });

    const confirmedComp: A2UIMerceologicalSheetComponent = {
      type: 'merceological_sheet',
      id: 'ms-confirmed',
      mode: 'confirmed_summary',
      title: 'Ficha Merceológica Validada',
      sheet: { ...sheet, confirmedByUser: true },
    };

    const { rerender } = render(
      <MerceologicalSheetCard component={confirmedComp} onSubmit={vi.fn()} />
    );

    // Collapsed to 1 line — inputs not rendered until expanded
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ficha Merceológica Validada/i })).toBeInTheDocument();

    const hitlComp: A2UIMerceologicalSheetComponent = {
      type: 'merceological_sheet',
      id: 'ms-hitl',
      mode: 'hitl_validation',
      title: 'Validación Merceológica HITL',
      sheet,
    };
    const onSubmit = vi.fn();
    const onAcceptTentative = vi.fn();

    rerender(
      <MerceologicalSheetCard
        component={hitlComp}
        tentativeProposal={{
          hsCode: '8501.52.10.00',
          title: 'Motor CA polifásico > 750 W hasta 75 kW',
          confidencePct: 68,
        }}
        onSubmit={onSubmit}
        onAcceptTentative={onAcceptTentative}
      />
    );

    const tentativeBtn = screen.getByRole('button', { name: /Usar 8501\.52\.10\.00/i });
    await user.click(tentativeBtn);
    expect(onAcceptTentative).toHaveBeenCalledWith('8501.52.10.00');

    // Type into missing critical input and press Enter to submit
    const specInput = screen.getByLabelText(/Especificaciones técnicas/i);
    await user.type(specInput, '15 kW 440V trifásico{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].attributes.find((a: { key: string }) => a.key === 'especificaciones_tecnicas')?.value).toContain('15 kW');

    // Re-pressing Enter / double-clicking Confirm does not duplicate submit
    await user.click(screen.getByRole('button', { name: /Confirmar ficha y clasificar/i }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('QuestionnaireCard renders 1-click pill chips when options <= 5 and updates live X/N counter', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const questionnaire: A2UIQuestionnaireComponent = {
      type: 'questionnaire',
      id: 'q-1',
      title: 'Datos críticos del motor',
      fields: [
        {
          id: 'power',
          label: 'Potencia nominal',
          fieldType: 'select',
          options: ['<= 750 W', '750 W - 75 kW', '> 75 kW'],
        },
        {
          id: 'voltage',
          label: 'Voltaje',
          fieldType: 'text',
          placeholder: '220V',
          unit: 'V',
        },
      ],
    };

    render(<QuestionnaireCard component={questionnaire} onSubmit={onSubmit} />);
    expect(screen.getByText('0/2')).toBeInTheDocument();

    const chip = screen.getByRole('button', { name: '750 W - 75 kW' });
    await user.click(chip);
    expect(screen.getByText('1/2')).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('220V'), '440');
    expect(screen.getByText('2/2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Continuar/i }));
    expect(onSubmit).toHaveBeenCalledWith({ power: '750 W - 75 kW', voltage: '440' });
  });

  it('DisambiguationCard renders numbered options and emits selection on click', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const disambig: A2UIDisambiguationComponent = {
      type: 'disambiguation',
      id: 'd-1',
      question: 'Selecciona el rango de potencia',
      options: [
        { id: 'o1', label: 'Hasta 750 W', technicalDetail: 'Motores pequeños', suggestedHsHint: '8501.51' },
        { id: 'o2', label: 'Entre 750 W y 75 kW', technicalDetail: 'Uso industrial', suggestedHsHint: '8501.52' },
      ],
    };

    render(<DisambiguationCard component={disambig} onSelect={onSelect} />);
    const opt2 = screen.getByRole('button', { name: /Entre 750 W y 75 kW/i });
    expect(within(opt2).getByText('2')).toBeInTheDocument();
    await user.keyboard('2');
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(disambig.options[1]);

    // Subsequent numeric key or click does not fire duplicate selection
    await user.keyboard('1');
    await user.click(opt2);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('LegalNoticeCard collapses to 1 line for info without mandatory permits and expands full checklist for warning/mandatory', async () => {
    const user = userEvent.setup();
    const infoNotice: A2UILegalNoticeComponent = {
      type: 'legal_notice',
      id: 'ln-info',
      severity: 'info',
      authority: 'SENIAT',
      title: 'Régimen ordinario verificado',
      summary: 'Sin permisos previos obligatorios.',
      requiredPermits: [],
    };

    const { rerender } = render(<LegalNoticeCard component={infoNotice} />);
    expect(screen.queryByText('Sin permisos previos obligatorios.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Régimen ordinario verificado/i }));
    expect(screen.getByText('Sin permisos previos obligatorios.')).toBeInTheDocument();

    const warnNotice: A2UILegalNoticeComponent = {
      type: 'legal_notice',
      id: 'ln-warn',
      severity: 'warning',
      authority: 'SENIAT',
      title: 'Control sanitario SACS requerido',
      summary: 'Requiere permiso previo obligatorio.',
      requiredPermits: [
        { code: 'R4', name: 'Registro Sanitario', organism: 'SACS', mandatory: true },
      ],
    };

    rerender(<LegalNoticeCard component={warnNotice} />);
    expect(screen.getByText('Requiere permiso previo obligatorio.')).toBeInTheDocument();
    expect(screen.getByText(/Registro Sanitario/)).toBeInTheDocument();
  });

  it('omits conditional_exempt NTM assessments from LegalNoticeCard pre-dispatch checklist', () => {
    const exemptNotice: A2UILegalNoticeComponent = {
      type: 'legal_notice',
      id: 'legal-exempt-1',
      severity: 'info',
      authority: 'SENIAT / OGA',
      title: 'Régimen Legal (General)',
      summary: 'Permiso RL-5 exento por uso industrial.',
      requiredPermits: [
        {
          code: 'RL-5',
          organism: 'MPPS',
          name: 'Permiso Sanitario',
          mandatory: false,
          applicability: 'conditional_exempt',
        },
      ],
    };
    render(<LegalNoticeCard component={exemptNotice} defaultCollapsed={false} />);
    expect(screen.queryByText(/Recaudos previos al despacho/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('DocumentSummaryCard shows batch open CTA when isBatch is true', async () => {
    const user = userEvent.setup();
    const onOpenBatch = vi.fn();
    const docSummary: A2UIDocumentSummaryComponent = {
      type: 'document_summary',
      id: 'doc-1',
      docTypesDetected: ['Bill of Lading', 'Factura Comercial'],
      documentReference: 'INV-2026-0918',
      totalDeclaredValue: 'USD 28,400',
      itemsCount: 4,
      isBatch: true,
    };

    render(<DocumentSummaryCard component={docSummary} onOpenBatch={onOpenBatch} />);
    await user.click(screen.getByRole('button', { name: /Abrir Lote/i }));
    expect(onOpenBatch).toHaveBeenCalledTimes(1);
  });

  it('VerdictCard deduplicates repeated RGI rules before slicing without duplicate React key warnings', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <VerdictCard
          verdict={{
            ...sampleVerdict,
            rgiApplied: ['RGI 1', 'RGI 1', 'RGI 6'],
          }}
        />,
      );

      expect(errorSpy).not.toHaveBeenCalled();
      expect(screen.getAllByText('RGI 1')).toHaveLength(1);
      expect(screen.getByText('RGI 6')).toBeInTheDocument();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('MerceologicalSheetCard auto-focuses first missing input only on fine-pointer (desktop) devices', () => {
    const originalMatchMedia = window.matchMedia;
    const sheet = buildDefaultMerceologicalSheet('Bomba centrífuga', {});
    const hitlComp: A2UIMerceologicalSheetComponent = {
      type: 'merceological_sheet',
      id: 'ms-focus-test',
      mode: 'hitl_validation',
      title: 'Validación Merceológica',
      sheet,
    };

    try {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })),
      });

      const { unmount } = render(
        <MerceologicalSheetCard component={hitlComp} onSubmit={vi.fn()} />,
      );
      expect(document.activeElement).toBe(document.body);
      unmount();

      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: query === '(pointer: fine)',
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })),
      });

      render(<MerceologicalSheetCard component={hitlComp} onSubmit={vi.fn()} />);
      expect(document.activeElement?.tagName).toBe('INPUT');
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('VerdictCard shows a single brand-blue primary action and switches to "Clasificación sellada" once approved', () => {
    const { rerender } = render(<VerdictCard verdict={sampleVerdict} canSeal />);

    const primary = screen.getByRole('button', { name: /Sellar y exportar/i });
    expect(primary.className).toContain('bg-accent-brand');
    expect(screen.queryByRole('button', { name: /Ver Dossier/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Exportar PDF/i })).not.toBeInTheDocument();
    expect(screen.getByText('Clasificación sugerida')).toBeInTheDocument();

    rerender(
      <VerdictCard
        verdict={sampleVerdict}
        canSeal
        sealState={{ status: 'approved', approvedBy: 'Ana', approvedAt: '2026-11-28T12:00:00.000Z' }}
      />,
    );
    expect(screen.getByText('Clasificación sellada')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Dictamen sellado por Ana/i })).toBeInTheDocument();
  });

  it('inline HITL and notice cards expose semantic <h3> headings', () => {
    const sheet = buildDefaultMerceologicalSheet('Válvula industrial', {});
    render(
      <>
        <MerceologicalSheetCard
          component={{
            type: 'merceological_sheet',
            id: 'ms-h3',
            mode: 'hitl_validation',
            title: 'Ficha Técnica HITL',
            sheet,
          }}
          onSubmit={vi.fn()}
        />
        <QuestionnaireCard
          component={{
            type: 'questionnaire',
            id: 'q-h3',
            title: 'Cuestionario técnico',
            fields: [{ id: 'f1', label: 'Material', fieldType: 'text' }],
          }}
          onSubmit={vi.fn()}
        />
        <DisambiguationCard
          component={{
            type: 'disambiguation',
            id: 'd-h3',
            question: 'Elige la opción correcta',
            options: [{ id: 'o1', label: 'Opción A', technicalDetail: 'Detalle A' }],
          }}
          onSelect={vi.fn()}
        />
        <LegalNoticeCard
          component={{
            type: 'legal_notice',
            id: 'ln-h3',
            severity: 'warning',
            authority: 'SENIAT',
            title: 'Aviso normativo SENCAMER',
            summary: 'Requiere revisión previa.',
            requiredPermits: [],
          }}
        />
      </>,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Ficha Técnica HITL' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Cuestionario técnico' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Elige la opción correcta' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Aviso normativo SENCAMER' })).toBeInTheDocument();
  });

  it('collapses warning LegalNoticeCard when defaultCollapsed is set and expands cleanly on click', async () => {
    const user = userEvent.setup();
    const warnNotice: A2UILegalNoticeComponent = {
      type: 'legal_notice',
      id: 'ln-collapsed',
      severity: 'warning',
      authority: 'SENIAT / OGA',
      title: 'OGA Permit: RL-5',
      summary: 'Requisito previo al despacho para 0901.21.00.20.',
      requiredPermits: [
        { code: 'RL-5', organism: 'MPPS (Salud)', name: 'Certificado Sanitario', mandatory: true },
        { code: 'RL-6', organism: 'MPP Agricultura', name: 'Permiso Sanitario', mandatory: true },
      ],
    };

    render(<LegalNoticeCard component={warnNotice} defaultCollapsed />);
    expect(screen.queryByText('Requisito previo al despacho para 0901.21.00.20.')).not.toBeInTheDocument();
    const trigger = screen.getByRole('button', { name: /RL-5, RL-6/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    expect(screen.getByText('Certificado Sanitario')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Contraer aviso normativo/i })).toHaveAttribute('aria-expanded', 'true');
  });

  it('QuestionnaireCard renders nothing when fields array is empty', () => {
    const { container } = render(
      <QuestionnaireCard
        component={{ type: 'questionnaire', id: 'q-empty', title: 'Afinemos detalles', fields: [] }}
        onSubmit={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('VerdictCard shows preliminary guidance without SealProposalBar when isPreliminary and hides duplicate summary when hasLegalNotice', () => {
    const onOpenDossier = vi.fn();
    render(
      <VerdictCard
        verdict={sampleVerdict}
        canSeal
        isPreliminary
        hasLegalNotice
        onOpenDossier={onOpenDossier}
      />,
    );

    expect(screen.getByText('Orientación preliminar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sellar y exportar/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Certificado SENCAMER aplicable')).not.toBeInTheDocument();
    expect(screen.getByText('Orientación preliminar').closest('section')?.className).toContain('tos-fade');
    expect(screen.getByText('Orientación preliminar').closest('section')?.className).not.toContain('tos-rise');
    screen.getByRole('button', { name: /Ver borrador/i }).click();
    expect(onOpenDossier).toHaveBeenCalledTimes(1);
  });

  it('StatusPill uses high-contrast amber ink tokens (WCAG 2 AA >= 4.5:1) for in_review, needs_review, and warning', () => {
    render(
      <div>
        <StatusPill variant="in_review" />
        <StatusPill variant="needs_review" />
        <StatusPill variant="warning" />
      </div>,
    );

    for (const label of ['En revisión', 'Requiere revisión', 'Atención OGA']) {
      const pill = screen.getByText(label);
      expect(pill.className).toContain('text-amber-900');
      expect(pill.className).toContain('dark:text-amber-200');
      expect(pill.className).not.toContain('text-amber-700');
    }
  });

  it('ThreadInlineCards renders VerdictCard as Orientación preliminar without seal CTA when dossier.unresolved is non-empty', () => {
    render(
      <ThreadInlineCards
        message={{
          id: 'm-unres-1',
          role: 'assistant',
          text: 'Tengo una orientación preliminar.',
          createdAt: '2026-12-01T12:00:00.000Z',
          jurisdictionId: 've-seniat',
          envelope: {
            assistantMessage: 'Orientación preliminar',
            classificationStatus: 'classified',
            workflowState: 'classified',
            inlineComponents: [sampleVerdict],
            canvasComponents: [
              {
                type: 'dossier',
                id: 'dos-unres-1',
                title: 'Dictamen Técnico',
                hsCode: sampleVerdict.hsCode,
                officialDescription: sampleVerdict.description,
                jurisdictionName: 'Venezuela (SENIAT)',
                rgiSteps: [],
                legalNotes: [],
                technicalSpecs: [],
                permits: [],
                unresolved: ['País de origen específico por confirmar'],
              },
            ],
          },
        }}
        actions={{
          canSeal: true,
          onOpenCanvasTab: vi.fn(),
          onExportPdf: vi.fn(),
          onSaveSku: vi.fn(),
          onSubmitSheet: vi.fn(),
          onAcceptTentative: vi.fn(),
          onSubmitQuestionnaire: vi.fn(),
          onSelectDisambiguation: vi.fn(),
          onSealAndExport: vi.fn(),
        }}
      />,
    );

    expect(screen.getByText('Orientación preliminar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sellar y exportar/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Ver borrador/i })).toBeInTheDocument();
  });

  it('VerdictCard "Responder en chat" focuses the active thread slot textarea instead of a hidden mounted thread', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <div hidden>
          <textarea aria-label="Consulta arancelaria o descripción de mercancía" data-testid="hidden-composer" />
        </div>
        <div data-active-thread-slot="true">
          <VerdictCard verdict={sampleVerdict} isPreliminary />
          <textarea aria-label="Consulta arancelaria o descripción de mercancía" data-testid="active-composer" />
        </div>
      </div>,
    );

    await user.click(screen.getByRole('button', { name: /Responder en chat/i }));
    expect(document.activeElement).toBe(screen.getByTestId('active-composer'));
  });

  it('MerceologicalSheetCard renders a full-width textarea for long technical specs and submits on Enter', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const longSpec =
      'Pantalla LCD 15 pulgadas; 2 transductores (convexo abdominal y lineal vascular); batería recargable de litio';
    const sheet = buildDefaultMerceologicalSheet('Ultrasonido Doppler a color', {
      especificaciones_tecnicas: longSpec,
    });

    render(
      <MerceologicalSheetCard
        component={{
          type: 'merceological_sheet',
          id: 'ms-long',
          mode: 'hitl_validation',
          title: 'Confirma las especificaciones',
          sheet,
        }}
        onSubmit={onSubmit}
      />,
    );

    const specField = screen.getByLabelText(/Especificaciones técnicas/i);
    expect(specField.tagName).toBe('TEXTAREA');
    expect(specField.closest('label')?.className).toContain('sm:col-span-2');
    await user.type(specField, '{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('VerdictCard renders a unified metrics strip and typographic RGI/UF metadata without extra pill borders', () => {
    const { container } = render(
      <VerdictCard
        verdict={{ ...sampleVerdict, statisticalUnit: 'u' }}
        canSeal
      />,
    );

    const metricsGrid = container.querySelector('.divide-x.divide-border-hairline');
    expect(metricsGrid).not.toBeNull();
    expect(screen.getByText('UF: u').className).not.toContain('border');
  });

  it('ThreadInlineCards hides duplicate client chip and seal question on VerdictCard when Canvas is open', () => {
    const canvasCtx = {
      showCanvas: true,
      hasCanvas: true,
    } as unknown as CanvasActionsContextValue;

    render(
      <CanvasActionsProvider value={canvasCtx}>
        <ThreadInlineCards
          message={{
            id: 'm-split-1',
            role: 'assistant',
            text: 'Clasificación lista.',
            createdAt: '2026-12-03T18:00:00.000Z',
            jurisdictionId: 've-seniat',
            envelope: {
              assistantMessage: 'Clasificación lista.',
              classificationStatus: 'classified',
              workflowState: 'classified',
              inlineComponents: [sampleVerdict],
              canvasComponents: [],
            },
          }}
          actions={{
            canSeal: true,
            clientRef: null,
            onChangeClientRef: vi.fn(),
            onOpenCanvasTab: vi.fn(),
            onExportPdf: vi.fn(),
            onSaveSku: vi.fn(),
            onSubmitSheet: vi.fn(),
            onAcceptTentative: vi.fn(),
            onSubmitQuestionnaire: vi.fn(),
            onSelectDisambiguation: vi.fn(),
            onSealAndExport: vi.fn(),
          }}
        />
      </CanvasActionsProvider>,
    );

    expect(screen.queryByText('¿Sello este dictamen?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cliente o referencia en la propuesta' })).toBeNull();
    expect(screen.getByRole('button', { name: /Sellar y exportar/i })).toBeInTheDocument();
  });
});
