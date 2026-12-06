// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasArtifactItem } from '@/lib/workspace/canvas-artifacts';
import { useWorkspaceShortcuts } from '@/lib/workspace/use-workspace-shortcuts';
import { CanvasArtifactDrawer } from './CanvasArtifactDrawer';

const ITEMS: CanvasArtifactItem[] = [
  { key: 'm1:dossier', messageId: 'm1', kind: 'dossier', kindLabel: 'Dictamen', code: '8504.40.90.00', title: 'Inversor solar', createdAt: '2026-11-28T10:00:00Z', versionNumber: 1, isPrimary: true, emittedDirectly: true, sealed: true },
  { key: 'm1:calculator', messageId: 'm1', kind: 'calculator', kindLabel: 'Tributos CIF', code: '8504.40.90.00', title: 'Liquidación CIF · 8504', createdAt: '2026-11-28T10:00:00Z', versionNumber: 1, isPrimary: false, emittedDirectly: false },
];

describe('CanvasArtifactDrawer', () => {
  it('filters current-task artifacts by kind pill and search, shows Sellado/Abierta badges, and closes on Escape', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onClose = vi.fn();

    render(
      <CanvasArtifactDrawer
        open
        artifacts={ITEMS}
        openKeys={['m1:dossier']}
        activeKey="m1:dossier"
        onSelectArtifact={onSelect}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('complementary', { name: /Artefactos de esta tarea/i })).toBeInTheDocument();
    expect(screen.getByText('Sellado')).toBeInTheDocument();
    expect(screen.getByText('Abierta')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tributos CIF' }));
    expect(screen.queryByText('Inversor solar')).not.toBeInTheDocument();
    expect(screen.getByText('Liquidación CIF · 8504')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Todos' }));
    await user.type(screen.getByLabelText(/Buscar artefacto en esta tarea/i), 'Inversor');
    expect(screen.getByText('Inversor solar')).toBeInTheDocument();
    expect(screen.queryByText('Liquidación CIF · 8504')).not.toBeInTheDocument();

    await user.click(screen.getByText('Inversor solar'));
    expect(onSelect).toHaveBeenCalledWith(ITEMS[0]);
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('consumes Escape without closing the parent Canvas via useWorkspaceShortcuts', async () => {
    const user = userEvent.setup();
    const onCloseDrawer = vi.fn();
    const onCloseCanvas = vi.fn();

    function DrawerWithShortcuts() {
      useWorkspaceShortcuts({
        canvasOpen: true,
        hasOpenModal: false,
        onFocusComposer: vi.fn(),
        onNewThread: vi.fn(),
        onCloseCanvas,
      });
      return (
        <CanvasArtifactDrawer
          open
          artifacts={ITEMS}
          openKeys={['m1:dossier']}
          activeKey="m1:dossier"
          onSelectArtifact={vi.fn()}
          onClose={onCloseDrawer}
        />
      );
    }

    render(<DrawerWithShortcuts />);
    await user.keyboard('{Escape}');

    expect(onCloseDrawer).toHaveBeenCalledTimes(1);
    expect(onCloseCanvas).not.toHaveBeenCalled();
  });
});
