// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ThreadHistoryList } from '../molecules/ThreadHistoryList';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import type { WorkspaceThread } from '@/lib/workspace/types';

describe('ThreadHistoryList loading state', () => {
  it('renders a loading status skeleton and hides empty text while threads are loading', () => {
    render(
      <ThreadHistoryList
        threads={[]}
        loading
        activeThreadId={null}
        onSelectThread={vi.fn()}
        onDeleteThread={vi.fn()}
      />,
    );

    expect(screen.getByRole('status', { name: /Cargando conversaciones/i })).toBeTruthy();
    expect(screen.queryByText(/Tus clasificaciones aparecerán aquí/i)).toBeNull();
  });

  it('renders empty state copy when not loading and no threads exist', () => {
    render(
      <ThreadHistoryList
        threads={[]}
        loading={false}
        activeThreadId={null}
        onSelectThread={vi.fn()}
        onDeleteThread={vi.fn()}
      />,
    );

    expect(screen.queryByRole('status', { name: /Cargando conversaciones/i })).toBeNull();
    expect(screen.getByText(/Tus clasificaciones aparecerán aquí/i)).toBeTruthy();
  });

  it('surfaces live running tasks in top "En ejecución" section without duplicating them under Hoy', () => {
    const runningThread: WorkspaceThread = {
      id: 't-live-1',
      title: 'Inversor solar 5 kW',
      jurisdictionId: 've-seniat',
      status: 'regular',
      messages: [
        {
          id: 'u-1',
          role: 'user',
          text: 'Inversor solar 5 kW',
          createdAt: new Date().toISOString(),
          jurisdictionId: 've-seniat',
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const liveMap = new Map<string, UnifiedLiveTask>([
      [
        't-live-1',
        {
          id: 'eve:slot-1',
          kind: 'eve',
          slotKey: 'slot-1',
          threadId: 't-live-1',
          title: 'Inversor solar 5 kW',
          phaseLabel: 'Aplicando RGI 1→6…',
        },
      ],
    ]);

    render(
      <ThreadHistoryList
        threads={[runningThread]}
        activeThreadId={null}
        liveTaskByThreadId={liveMap}
        onSelectThread={vi.fn()}
        onDeleteThread={vi.fn()}
      />,
    );

    expect(screen.getByText('En ejecución')).toBeTruthy();
    expect(screen.getByText('Aplicando RGI 1→6…')).toBeTruthy();
    expect(screen.getAllByText('Inversor solar 5 kW')).toHaveLength(1);
    expect(screen.queryByText(/Sin procesos activos en curso/i)).toBeNull();
  });

  it('clears search on Escape and offers a one-click reset when no threads match', async () => {
    const user = userEvent.setup();
    const nowIso = new Date().toISOString();
    const thread: WorkspaceThread = {
      id: 't-1',
      title: 'Compresor industrial',
      jurisdictionId: 've-seniat',
      status: 'regular',
      processKind: 'single_ruling',
      operationalStatus: 'processing',
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    render(
      <ThreadHistoryList
        threads={[thread]}
        activeThreadId={null}
        onSelectThread={vi.fn()}
        onDeleteThread={vi.fn()}
      />,
    );

    const searchInput = screen.getByRole('textbox', { name: /Buscar en historial/i });
    await user.type(searchInput, 'inexistente');
    expect(screen.getByText(/No hay despachos para/i)).toBeTruthy();

    const resetButtons = screen.getAllByRole('button', { name: /Limpiar búsqueda/i });
    expect(resetButtons).toHaveLength(2);
    await user.click(resetButtons[1]!);
    expect(screen.getByText('Compresor industrial')).toBeTruthy();

    await user.type(searchInput, 'otro');
    expect(screen.getByText(/No hay despachos para/i)).toBeTruthy();
    await user.keyboard('{Escape}');
    expect((searchInput as HTMLInputElement).value).toBe('');
    expect(screen.getByText('Compresor industrial')).toBeTruthy();
  });

  it('ignores Escape during IME composition without clearing query or calling preventDefault', async () => {
    const user = userEvent.setup();
    const thread: WorkspaceThread = {
      id: 't-ime-1',
      title: 'Bomba centrífuga 2 HP',
      jurisdictionId: 've-seniat',
      status: 'regular',
      messages: [
        {
          id: 'u-1',
          role: 'user',
          text: 'Bomba centrífuga 2 HP',
          createdAt: new Date().toISOString(),
          jurisdictionId: 've-seniat',
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    render(
      <ThreadHistoryList
        threads={[thread]}
        activeThreadId={null}
        onSelectThread={vi.fn()}
        onDeleteThread={vi.fn()}
      />,
    );

    const searchInput = screen.getByRole('textbox', { name: /Buscar en historial/i });
    await user.type(searchInput, 'inexistente');

    const composingEscape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingEscape, 'isComposing', { value: true });
    searchInput.dispatchEvent(composingEscape);

    expect(composingEscape.defaultPrevented).toBe(false);
    expect((searchInput as HTMLInputElement).value).toBe('inexistente');
  });

  it('filters by operational status pills and supports ArrowDown/ArrowUp keyboard navigation', async () => {
    const user = userEvent.setup();
    const nowIso = new Date().toISOString();
    const tAction: WorkspaceThread = {
      id: 't-action',
      title: 'Válvula solenoide',
      jurisdictionId: 've-seniat',
      status: 'regular',
      processKind: 'single_ruling',
      operationalStatus: 'needs_input',
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const tReview: WorkspaceThread = {
      id: 't-review',
      title: 'Motor eléctrico 2HP',
      jurisdictionId: 've-seniat',
      status: 'regular',
      processKind: 'single_ruling',
      operationalStatus: 'in_review',
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    render(
      <ThreadHistoryList
        threads={[tAction, tReview]}
        activeThreadId={null}
        onSelectThread={vi.fn()}
        onDeleteThread={vi.fn()}
      />,
    );

    const actionFilter = screen.getByRole('button', { name: /Requieren dato/i });
    await user.click(actionFilter);
    expect(screen.getByText('Válvula solenoide')).toBeTruthy();
    expect(screen.queryByText('Motor eléctrico 2HP')).toBeNull();

    await user.click(screen.getByRole('button', { name: /^Todos/i }));
    const firstRowBtn = screen.getByRole('button', { name: /^Válvula solenoide/i });
    firstRowBtn.focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Motor eléctrico 2HP/i }));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(firstRowBtn);
  });

  it('counts only status threads visible in the grouped sidebar', () => {
    const now = Date.now();
    const visibleThread: WorkspaceThread = {
      id: 't-visible',
      title: 'Válvula visible',
      jurisdictionId: 've-seniat',
      status: 'regular',
      processKind: 'single_ruling',
      operationalStatus: 'needs_input',
      messages: [],
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    };
    const staleQuickLookup: WorkspaceThread = {
      id: 't-stale-quick',
      title: 'Consulta rápida antigua',
      jurisdictionId: 've-seniat',
      status: 'regular',
      processKind: 'quick_lookup',
      operationalStatus: 'needs_input',
      messages: [],
      createdAt: new Date(now - 72 * 60 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 72 * 60 * 60 * 1000).toISOString(),
    };

    render(
      <ThreadHistoryList
        threads={[visibleThread, staleQuickLookup]}
        activeThreadId={null}
        onSelectThread={vi.fn()}
        onDeleteThread={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /Requieren dato 1/i })).toBeTruthy();
  });

  it('resets the selected status filter when its final matching thread disappears', async () => {
    const user = userEvent.setup();
    const nowIso = new Date().toISOString();
    const needsInput: WorkspaceThread = {
      id: 't-needs-input',
      title: 'Pendiente',
      jurisdictionId: 've-seniat',
      status: 'regular',
      processKind: 'single_ruling',
      operationalStatus: 'needs_input',
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const inReview: WorkspaceThread = {
      id: 't-in-review',
      title: 'En revisión',
      jurisdictionId: 've-seniat',
      status: 'regular',
      processKind: 'single_ruling',
      operationalStatus: 'in_review',
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const props = {
      activeThreadId: null,
      onSelectThread: vi.fn(),
      onDeleteThread: vi.fn(),
    };
    const { rerender } = render(<ThreadHistoryList threads={[needsInput, inReview]} {...props} />);

    await user.click(screen.getByRole('button', { name: /Requieren dato/i }));
    rerender(<ThreadHistoryList threads={[inReview]} {...props} />);
    expect(screen.getByRole('button', { name: /^Todos/i })).toHaveAttribute('aria-pressed', 'true');

    rerender(<ThreadHistoryList threads={[needsInput, inReview]} {...props} />);
    expect(screen.getByText('Pendiente')).toBeTruthy();
    expect(screen.getAllByText('En revisión')).toHaveLength(2);
  });

  it('renders 2-line rows with status dot, mono headline, and clientRef without uppercase intent pills', () => {
    const nowIso = new Date().toISOString();
    const thread: WorkspaceThread = {
      id: 't-2line',
      title: 'Bomba sumergible 3HP',
      jurisdictionId: 've-seniat',
      status: 'regular',
      processKind: 'single_ruling',
      operationalStatus: 'processing',
      clientRef: 'Importadora Andes',
      messages: [
        {
          id: 'u-1',
          role: 'user',
          text: 'Bomba sumergible 3HP',
          createdAt: nowIso,
          jurisdictionId: 've-seniat',
        },
        {
          id: 'a-1',
          role: 'assistant',
          text: 'Clasificado.',
          createdAt: nowIso,
          jurisdictionId: 've-seniat',
          envelope: {
            assistantMessage: 'Clasificado.',
            classificationStatus: 'classified',
            inlineComponents: [
              {
                type: 'verdict',
                id: 'v-1',
                hsCode: '8413.70.10.00',
                description: 'Bombas centrífugas',
                adValoremPercent: 10,
                vatPercent: 16,
                customsFeePercent: 1,
                legalRegimeCode: 'RL-1',
                legalRegimeSummary: 'Sin permiso',
                confidenceLabel: 'Alto (94%)',
                rgiApplied: ['RGI 1', 'RGI 6'],
              },
            ],
            canvasComponents: [],
          },
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const { container } = render(
      <ThreadHistoryList
        threads={[thread]}
        activeThreadId={null}
        onSelectThread={vi.fn()}
        onDeleteThread={vi.fn()}
      />,
    );

    const rowBtn = screen.getByRole('button', { name: /^Bomba sumergible 3HP/i });
    expect(rowBtn).toHaveTextContent('8413.70.10.00');
    expect(rowBtn).toHaveTextContent('Importadora Andes');
    expect(rowBtn.querySelector('.uppercase')).toBeNull();
    expect(container.querySelector('[role="group"][aria-label="Filtrar por estado"]')).toBeNull();
  });
});
