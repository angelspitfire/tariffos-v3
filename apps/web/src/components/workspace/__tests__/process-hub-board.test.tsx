// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getProcessSlaBadge } from '@/lib/workspace/thread-process-meta';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { ProcessHubView } from '../organisms/ProcessHubView';

const NOW = new Date('2026-12-03T12:00:00Z').getTime();

const BOARD_THREADS: WorkspaceThread[] = [
  {
    id: 'p-stale',
    title: 'Válvula industrial 2"',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'single_ruling',
    operationalStatus: 'needs_input',
    clientRef: 'Industrias Lara',
    primaryHsCode: '8481.80.99.00',
    messages: [],
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: new Date(Date.now() - 50 * 3_600_000).toISOString(),
  },
  {
    id: 'p-arch',
    title: 'Tornillos acero M8',
    jurisdictionId: 've-seniat',
    status: 'archived',
    processKind: 'single_ruling',
    operationalStatus: 'archived',
    messages: [],
    createdAt: '2026-11-20T08:00:00Z',
    updatedAt: '2026-11-21T08:00:00Z',
  },
];

describe('ProcessHubView Board & SLA enhancements', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('computes SLA aging badges only for needs_input and in_review >= 24h', () => {
    const h26 = new Date(NOW - 26 * 3_600_000).toISOString();
    const h50 = new Date(NOW - 50 * 3_600_000).toISOString();
    const h4 = new Date(NOW - 4 * 3_600_000).toISOString();

    expect(getProcessSlaBadge('needs_input', h26, NOW)).toEqual({ label: '+24h', severity: 'warning' });
    expect(getProcessSlaBadge('in_review', h50, NOW)).toEqual({ label: '+48h', severity: 'critical' });
    expect(getProcessSlaBadge('needs_input', h4, NOW)).toBeNull();
    expect(getProcessSlaBadge('approved', h50, NOW)).toBeNull();
    expect(getProcessSlaBadge('processing', h50, NOW)).toBeNull();
  });

  it('supports drag-and-drop between board columns, quick status select, SLA badge, inline ClientRef, restore, and view persistence', async () => {
    const user = userEvent.setup();
    const onMoveStatus = vi.fn();
    const onRestoreProcess = vi.fn();
    const onUpdateClientRef = vi.fn();

    const { unmount } = render(
      <ProcessHubView
        threads={BOARD_THREADS}
        onMoveStatus={onMoveStatus}
        onRestoreProcess={onRestoreProcess}
        onUpdateClientRef={onUpdateClientRef}
        onOpenProcess={vi.fn()}
        onArchiveProcess={vi.fn()}
        onNewThread={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // SLA +48h badge rendered on stale needs_input card
    expect(screen.getByText('+48h')).toBeInTheDocument();

    // Drag card to "Por aprobar" column
    const card = screen.getByText('Válvula industrial 2"').closest('article')!;
    const reviewCol = screen.getByRole('region', { name: /Columna Por aprobar/i });
    const dataTransfer = {
      data: {} as Record<string, string>,
      setData(k: string, v: string) { this.data[k] = v; },
      getData(k: string) { return this.data[k] ?? ''; },
    };
    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.dragOver(reviewCol, { dataTransfer });
    fireEvent.drop(reviewCol, { dataTransfer });
    expect(onMoveStatus).toHaveBeenCalledWith('p-stale', 'in_review');

    // Quick status select
    await user.selectOptions(screen.getByLabelText('Mover estado Válvula industrial 2"'), 'processing');
    expect(onMoveStatus).toHaveBeenCalledWith('p-stale', 'processing');

    // Inline Client/Ref edit from card
    await user.click(screen.getByRole('button', { name: /Etiquetar cliente o referencia: Industrias Lara/i }));
    const refInput = screen.getByLabelText('Cliente o referencia del despacho');
    await user.clear(refInput);
    await user.type(refInput, 'Lara · BL-99{Enter}');
    expect(onUpdateClientRef).toHaveBeenCalledWith('p-stale', 'Lara · BL-99');

    // Switch to Tabla -> persisted in localStorage
    await user.click(screen.getByRole('button', { name: /Tabla/i }));
    expect(window.localStorage.getItem('tariffos:process-hub-view-mode')).toBe('table');

    // Include archived -> Restore button visible
    await user.click(screen.getByRole('button', { name: /^Filtros/i }));
    await user.click(screen.getByLabelText('Ver archivados'));
    await user.click(screen.getByRole('button', { name: /Restaurar proceso Tornillos acero M8/i }));
    expect(onRestoreProcess).toHaveBeenCalledWith('p-arch');

    // Remounting preserves Tabla preference
    unmount();
    render(
      <ProcessHubView
        threads={BOARD_THREADS}
        onOpenProcess={vi.fn()}
        onArchiveProcess={vi.fn()}
        onNewThread={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /Tabla/i })).toHaveAttribute('aria-pressed', 'true');
  });
});
