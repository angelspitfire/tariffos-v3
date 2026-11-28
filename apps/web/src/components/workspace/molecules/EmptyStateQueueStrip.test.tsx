// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkspaceThread } from '@/lib/workspace/types';
import { EmptyStateQueueStrip } from './EmptyStateQueueStrip';

const THREADS: WorkspaceThread[] = [
  {
    id: 't-review',
    title: 'Concentrado aromático',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'oga_escalation',
    operationalStatus: 'in_review',
    clientRef: 'Polar · BL-12',
    primaryHsCode: '2106.90.29.00',
    messages: [],
    createdAt: '2026-11-28T09:00:00Z',
    updatedAt: '2026-11-28T11:00:00Z',
  },
  {
    id: 't-need',
    title: 'Válvula industrial acero',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'single_ruling',
    operationalStatus: 'needs_input',
    messages: [],
    createdAt: '2026-11-28T08:00:00Z',
    updatedAt: '2026-11-28T10:00:00Z',
  },
  {
    id: 't-done',
    title: 'Motor ya sellado',
    jurisdictionId: 've-seniat',
    status: 'regular',
    processKind: 'single_ruling',
    operationalStatus: 'approved',
    messages: [],
    createdAt: '2026-11-28T07:00:00Z',
    updatedAt: '2026-11-28T09:00:00Z',
  },
];

describe('EmptyStateQueueStrip (Fase 3)', () => {
  it('renders prioritized queue items on initial workspace screen and opens selected process or hub', async () => {
    const user = userEvent.setup();
    const onSelectThread = vi.fn();
    const onOpenProcessHub = vi.fn();

    render(
      <EmptyStateQueueStrip
        threads={THREADS}
        agencyRole="OWNER"
        onSelectThread={onSelectThread}
        onOpenProcessHub={onOpenProcessHub}
      />,
    );

    const section = screen.getByLabelText('Tu cola operativa');
    expect(section).toHaveTextContent('Concentrado aromático');
    expect(section).toHaveTextContent('Polar · BL-12');
    expect(section).toHaveTextContent('Válvula industrial acero');
    expect(section).not.toHaveTextContent('Motor ya sellado');

    await user.click(screen.getByRole('button', { name: /Concentrado aromático/i }));
    expect(onSelectThread).toHaveBeenCalledWith('t-review');

    await user.click(screen.getByRole('button', { name: /Ver todo en Procesos/i }));
    expect(onOpenProcessHub).toHaveBeenCalledTimes(1);
  });

  it('returns nothing when there are no actionable threads', () => {
    const { container } = render(
      <EmptyStateQueueStrip
        threads={[THREADS[2]!]}
        agencyRole="OWNER"
        onSelectThread={vi.fn()}
        onOpenProcessHub={vi.fn()}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});
