// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import { BackgroundTasksPill } from './BackgroundTasksPill';

const TASKS: UnifiedLiveTask[] = [
  {
    id: 'eve:slot-1',
    kind: 'eve',
    slotKey: 'slot-1',
    threadId: 't-1',
    title: 'Inversor solar híbrido 5 kW',
    phaseLabel: 'Aplicando RGI 1→6…',
  },
  {
    id: 'batch:upload',
    kind: 'batch',
    threadId: 't-2',
    title: 'manifiesto.csv',
    phaseLabel: 'Clasificando 6/12 ítems…',
    progressPct: 50,
  },
];

describe('BackgroundTasksPill', () => {
  it('renders nothing when there are no background tasks', () => {
    const { container } = render(<BackgroundTasksPill tasks={[]} onSelectTask={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows count pill, opens popover with live phases, and invokes onSelectTask cleanly', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(<BackgroundTasksPill tasks={TASKS} onSelectTask={onSelect} />);

    const trigger = screen.getByRole('button', { name: /2 tareas en ejecución/i });
    expect(trigger).toBeTruthy();
    expect(trigger.querySelector('.tos-live-dot')).not.toBeNull();

    await user.click(trigger);
    expect(screen.getByText('Inversor solar híbrido 5 kW')).toBeTruthy();
    expect(screen.getByText('Aplicando RGI 1→6…')).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();

    await user.click(screen.getByRole('menuitem', { name: /Inversor solar híbrido 5 kW/i }));
    expect(onSelect).toHaveBeenCalledWith(TASKS[0]);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
