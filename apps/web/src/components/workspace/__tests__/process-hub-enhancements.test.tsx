// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AgencyMemberSummary } from '@tariffos/shared-types';
import { sortThreadsForProcessHub } from '@/lib/workspace/thread-process-meta';
import { buildProcessHubCsv } from '@/lib/workspace/process-hub-csv';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { ProcessHubView } from '../organisms/ProcessHubView';

const TEAM: AgencyMemberSummary[] = [
  { userId: 'u-owner', email: 'ana@agencia.ve', fullName: 'Ana Owner', role: 'OWNER' },
  { userId: 'u-rev', email: 'carlos@agencia.ve', fullName: 'Carlos Revisor', role: 'REVIEWER' },
];

const THREADS: WorkspaceThread[] = [
  {
    id: 'p-sealed',
    title: 'Inversor solar 5kW',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'single_ruling',
    operationalStatus: 'approved',
    clientRef: 'Zeta Energy',
    primaryHsCode: '8504.40.90.00',
    messages: [],
    createdAt: '2026-11-28T07:00:00Z',
    updatedAt: '2026-11-28T12:00:00Z',
  },
  {
    id: 'p-review',
    title: 'Concentrado aromático',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'oga_escalation',
    operationalStatus: 'in_review',
    clientRef: 'Alpha Polar, CA',
    primaryHsCode: '2106.90.29.00',
    assignedToUserId: 'u-rev',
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
    clientRef: 'Beta Auto',
    primaryHsCode: 'Lote · 10 ítems',
    itemProgress: { total: 10, completed: 7, needsInfo: 3 },
    messages: [],
    createdAt: '2026-11-28T08:00:00Z',
    updatedAt: '2026-11-28T10:30:00Z',
  },
];

describe('ProcessHubView enhancements', () => {
  it('sorts threads by priority, oldest, recent, and client', () => {
    expect(sortThreadsForProcessHub(THREADS, 'recent').map((t) => t.id)).toEqual(['p-sealed', 'p-review', 'p-batch']);
    expect(sortThreadsForProcessHub(THREADS, 'oldest').map((t) => t.id)).toEqual(['p-batch', 'p-review', 'p-sealed']);
    expect(sortThreadsForProcessHub(THREADS, 'priority').map((t) => t.id)).toEqual(['p-batch', 'p-review', 'p-sealed']);
    expect(sortThreadsForProcessHub(THREADS, 'client').map((t) => t.id)).toEqual(['p-review', 'p-batch', 'p-sealed']);
  });

  it('builds UTF-8 BOM CSV with escaped fields and assignee name', () => {
    const csv = buildProcessHubCsv(THREADS, new Map([['u-rev', 'Carlos Revisor']]));
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Título,Estado,Tipo,Código HS,Cliente/Ref,Responsable,Actualizado');
    expect(csv).toContain('Concentrado aromático,Por aprobar,Viabilidad,2106.90.29.00,"Alpha Polar, CA",Carlos Revisor,');
  });

  it('renders batch progress bar, supports sorting, inline assignment, search clear, and filter reset', async () => {
    const user = userEvent.setup();
    const onAssignProcess = vi.fn<(id: string, userId: string | null, name?: string) => void>();

    render(
      <ProcessHubView
        threads={THREADS}
        teamMembers={TEAM}
        onAssignProcess={onAssignProcess}
        onOpenProcess={vi.fn()}
        onArchiveProcess={vi.fn()}
        onNewThread={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Batch progress bar & needsInfo indicator
    expect(screen.getByRole('progressbar', { name: /Progreso de lote Factura repuestos #404/i })).toBeInTheDocument();
    expect(screen.getByText(/3 con duda/i)).toBeInTheDocument();

    // Switch to Table view, open Filtros, and sort by priority -> p-batch (needs_input) appears first
    await user.click(screen.getByRole('button', { name: /Tabla/i }));
    expect(screen.queryByLabelText('Ordenar procesos')).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Filtros/i }));
    await user.selectOptions(screen.getByLabelText('Ordenar procesos'), 'priority');
    expect(screen.getByRole('button', { name: /^Filtros$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Limpiar filtros/i })).toBeNull();
    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'Factura repuestos #404',
      'Concentrado aromático',
      'Inversor solar 5kW',
    ]);

    // Inline assignment on p-batch
    const assignSelect = screen.getByLabelText('Asignar responsable Factura repuestos #404');
    await user.selectOptions(assignSelect, 'u-rev');
    expect(onAssignProcess).toHaveBeenCalledWith('p-batch', 'u-rev', 'Carlos Revisor');

    // Search -> empty state -> Limpiar filtros
    const searchInput = screen.getByLabelText('Filtrar procesos');
    await user.type(searchInput, 'inexistente-xyz');
    expect(screen.getByText(/No hay procesos operativos/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Exportar CSV/i })).toBeDisabled();

    await user.click(screen.getAllByRole('button', { name: /Limpiar filtros/i })[0]!);
    expect(screen.getByText('Concentrado aromático')).toBeInTheDocument();
    expect(within(screen.getByLabelText('Resumen de resultados')).getByText(/3 procesos/i)).toBeInTheDocument();

    // Selecting an actual filter increments the Filtros badge and reveals Limpiar filtros
    await user.selectOptions(screen.getByLabelText('Filtrar por tipo de proceso'), 'invoice_batch');
    expect(screen.getByRole('button', { name: /^Filtros\s*1$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Limpiar filtros/i })).toBeInTheDocument();
  });
});
