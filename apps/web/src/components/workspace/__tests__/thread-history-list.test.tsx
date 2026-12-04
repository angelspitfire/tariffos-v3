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

  it('clears the search query when Escape is pressed inside the search input', async () => {
    const user = userEvent.setup();
    const thread: WorkspaceThread = {
      id: 't-search-1',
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
    expect(screen.getByText(/No hay despachos para «inexistente»/i)).toBeTruthy();

    await user.keyboard('{Escape}');
    expect((searchInput as HTMLInputElement).value).toBe('');
    expect(screen.queryByText(/No hay despachos para «inexistente»/i)).toBeNull();
  });
});
