// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CanvasArtifactItem } from '@/lib/workspace/canvas-artifacts';
import { CanvasTabBar } from './CanvasTabBar';

const TABS: CanvasArtifactItem[] = [
  { key: 'm1:dossier', messageId: 'm1', kind: 'dossier', kindLabel: 'Dictamen', code: '8504.40.90.00', title: 'Inversor 5 kW', createdAt: '2026-11-28T10:00:00Z', versionNumber: 1, isPrimary: true, emittedDirectly: true },
  { key: 'm1:calculator', messageId: 'm1', kind: 'calculator', kindLabel: 'Tributos CIF', code: '8504.40.90.00', title: 'Liquidación CIF', createdAt: '2026-11-28T10:00:00Z', versionNumber: 1, isPrimary: false, emittedDirectly: true },
];

describe('CanvasTabBar', () => {
  it('renders closeable sibling tabs without nested buttons, marks unseen ready dot, and fires close & drawer callbacks', async () => {
    const user = userEvent.setup();
    const onSelectTab = vi.fn();
    const onCloseTab = vi.fn();
    const onToggleDrawer = vi.fn();

    render(
      <CanvasTabBar
        openTabs={TABS}
        activeKey="m1:dossier"
        unseenKeys={['m1:calculator']}
        totalArtifactsCount={4}
        drawerOpen={false}
        onSelectTab={onSelectTab}
        onCloseTab={onCloseTab}
        onToggleDrawer={onToggleDrawer}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Abrir drawer de artefactos/i }));
    expect(onToggleDrawer).toHaveBeenCalledTimes(1);

    const calcTab = screen.getByRole('tab', { name: /Tributos CIF/i });
    expect(calcTab.querySelector('.tos-live-dot')).not.toBeNull();
    await user.click(calcTab);
    expect(onSelectTab).toHaveBeenCalledWith('m1:calculator');
    expect(onCloseTab).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cerrar pestaña Tributos CIF' }));
    expect(onCloseTab).toHaveBeenCalledWith('m1:calculator');
  });
});
