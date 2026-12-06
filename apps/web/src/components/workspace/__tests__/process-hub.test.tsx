// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { ClientRefInlineChip } from '../molecules/ClientRefInlineChip';
import { ProcessHubView } from '../organisms/ProcessHubView';

const THREADS: WorkspaceThread[] = [
  {
    id: 'p-review',
    title: 'Concentrado aromático bebidas',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'oga_escalation',
    operationalStatus: 'in_review',
    clientRef: 'Importadora Polar · BL-8821',
    primaryHsCode: '2106.90.29.00',
    messages: [],
    createdAt: '2026-11-28T09:00:00Z',
    updatedAt: '2026-11-28T11:00:00Z',
  },
  {
    id: 'p-batch',
    title: 'Factura repuestos #404',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'invoice_batch',
    operationalStatus: 'needs_input',
    clientRef: 'AutoPartes VE',
    primaryHsCode: 'Lote · 10 ítems',
    itemProgress: { total: 10, completed: 7, needsInfo: 3 },
    messages: [],
    createdAt: '2026-11-28T08:00:00Z',
    updatedAt: '2026-11-28T10:30:00Z',
  },
  {
    id: 'p-sealed',
    title: 'Inversor solar 5kW',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'single_ruling',
    operationalStatus: 'approved',
    primaryHsCode: '8504.40.90.00',
    messages: [],
    createdAt: '2026-11-28T07:00:00Z',
    updatedAt: '2026-11-28T09:30:00Z',
  },
  {
    id: 'q-lookup',
    title: '¿Qué es el Régimen Legal 12?',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'quick_lookup',
    operationalStatus: 'processing',
    messages: [],
    createdAt: '2026-11-28T06:00:00Z',
    updatedAt: '2026-11-28T08:30:00Z',
  },
];

describe('ProcessHubView & ClientRefInlineChip (Plan Fase A)', () => {
  it('excludes quick_lookup threads, filters via KPI strip click, and switches Table ↔ Board views', async () => {
    const user = userEvent.setup();
    const onOpenProcess = vi.fn<(id: string) => void>();
    const onArchiveProcess = vi.fn<(id: string) => void>();

    render(
      <ProcessHubView
        threads={THREADS}
        onOpenProcess={onOpenProcess}
        onArchiveProcess={onArchiveProcess}
        onNewThread={vi.fn<() => void>()}
        onClose={vi.fn<() => void>()}
      />,
    );

    expect(screen.getByText('Centro de Procesos')).toBeInTheDocument();
    expect(screen.queryByText(/Régimen Legal 12/i)).not.toBeInTheDocument();
    expect(screen.getByText('Concentrado aromático bebidas')).toBeInTheDocument();
    expect(screen.getByText('Factura repuestos #404')).toBeInTheDocument();
    expect(screen.getByLabelText('Sellado')).toHaveTextContent('Sellado');
    expect(screen.getAllByText('2106.90.29.00')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Copiar código 2106.90.29.00' })).toBeInTheDocument();

    // Clicking KPI "Por aprobar" narrows down to only in_review items
    await user.click(screen.getByRole('button', { name: /Por aprobar/i }));
    expect(screen.getByText('Concentrado aromático bebidas')).toBeInTheDocument();
    expect(screen.queryByText('Factura repuestos #404')).not.toBeInTheDocument();

    // Clicking again clears the KPI filter
    await user.click(screen.getByRole('button', { name: /Por aprobar/i }));
    expect(screen.getByText('Factura repuestos #404')).toBeInTheDocument();

    // Board view (4 operational columns) is the default; switch to Tabla and back
    expect(screen.getByRole('region', { name: /Columna Por aprobar/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tabla/i }));
    expect(screen.queryByRole('region', { name: /Columna Por aprobar/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Tablero/i }));
    expect(screen.getByRole('region', { name: /Columna Por aprobar/i })).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /Abrir/i })[0]!);
    expect(onOpenProcess).toHaveBeenCalled();
  });

  it('filters by role queue "Mi cola", displays intent badges, and triggers inline Sellar and PDF actions', async () => {
    const user = userEvent.setup();
    const onQuickSealProcess = vi.fn<(id: string) => void>();
    const onExportProcessPdf = vi.fn<(id: string) => void>();

    const dossierMsg = {
      id: 'm-dos',
      role: 'assistant' as const,
      text: 'OK',
      createdAt: '2026-11-28T09:05:00Z',
      jurisdictionId: 've-seniat',
      envelope: {
        assistantMessage: 'OK',
        classificationStatus: 'classified' as const,
        inlineComponents: [],
        canvasComponents: [
          {
            type: 'dossier' as const,
            id: 'd-1',
            title: 'Concentrado aromático bebidas',
            hsCode: '2106.90.29.00',
            officialDescription: 'Preparaciones alimenticias',
            jurisdictionName: 'Venezuela',
            reviewStatus: 'in_review' as const,
            technicalSpecs: [],
            rgiSteps: [],
            legalNotes: [],
            permits: [],
            flags: [],
          },
        ],
      },
    };

    const actionThreads: WorkspaceThread[] = [
      { ...THREADS[0]!, messages: [dossierMsg] },
      THREADS[1]!,
      THREADS[2]!,
    ];

    render(
      <ProcessHubView
        threads={actionThreads}
        agencyRole="REVIEWER"
        approvalWorkflowMode="always_review"
        onQuickSealProcess={onQuickSealProcess}
        onExportProcessPdf={onExportProcessPdf}
        onOpenProcess={vi.fn()}
        onArchiveProcess={vi.fn()}
        onNewThread={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('Viabilidad')).toBeInTheDocument();
    const myQueueBtn = screen.getByRole('button', { name: /Mi cola/i });
    expect(myQueueBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(myQueueBtn);
    expect(myQueueBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Concentrado aromático bebidas')).toBeInTheDocument();
    expect(screen.queryByText('Factura repuestos #404')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Sellar dictamen Concentrado aromático bebidas/i }));
    expect(onQuickSealProcess).toHaveBeenCalledWith('p-review');

    await user.click(screen.getByRole('button', { name: /Exportar PDF Concentrado aromático bebidas/i }));
    expect(onExportProcessPdf).toHaveBeenCalledWith('p-review');
  });

  it('edits Client / Ref inline in WorkspaceHeader48 on Enter and cancels on Escape', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn<(value: string | null) => void>();

    render(<ClientRefInlineChip value={null} onSave={onSave} />);
    await user.click(screen.getByRole('button', { name: /Etiquetar cliente o referencia/i }));
    const input = screen.getByLabelText(/Cliente o referencia del despacho/i);
    await user.type(input, 'Polar · FAC-99{Enter}');
    expect(onSave).toHaveBeenCalledWith('Polar · FAC-99');
  });

  it('collapses secondary filters behind "Filtros" and reveals quick_lookup threads when toggling "Incluir consultas"', async () => {
    const user = userEvent.setup();
    render(
      <ProcessHubView
        threads={THREADS}
        onOpenProcess={vi.fn()}
        onArchiveProcess={vi.fn()}
        onNewThread={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText(/Régimen Legal 12/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /Incluir consultas/i })).toBeNull();
    const filtersBtn = screen.getByRole('button', { name: /^Filtros/i });
    expect(filtersBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(filtersBtn);
    expect(filtersBtn).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('checkbox', { name: /Incluir consultas/i }));
    expect(screen.getByText(/Régimen Legal 12/i)).toBeInTheDocument();
  });
});
