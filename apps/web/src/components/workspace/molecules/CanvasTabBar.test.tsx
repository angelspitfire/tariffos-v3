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
    const tablist = screen.getByRole('tablist', { name: 'Pestañas del Canvas' });
    expect(tablist.parentElement?.className).toContain('[scrollbar-gutter:stable]');
    expect(Array.from(tablist.children).every((el) => el.getAttribute('role') === 'tab')).toBe(true);
    expect(tablist.querySelectorAll('button:not([role="tab"])')).toHaveLength(0);
    expect(screen.getByRole('tab', { name: /Dictamen/i }).getAttribute('tabindex')).toBe('0');
    expect(calcTab.getAttribute('tabindex')).toBe('-1');
  });

  it('marks pending streaming artifact with aria-busy and pulsing indicator in quiet mode and tablist mode', () => {
    const pendingTab: CanvasArtifactItem = {
      key: 'pending:cls-1',
      messageId: 'pending:cls-1',
      kind: 'dossier',
      kindLabel: 'Dictamen',
      code: 'En curso',
      title: 'Inversor solar',
      createdAt: '',
      versionNumber: Number.MAX_SAFE_INTEGER,
      isPrimary: true,
      emittedDirectly: true,
      pending: true,
      phaseLabel: 'Aplicando RGI 1→6…',
    };
    const { rerender } = render(
      <CanvasTabBar
        openTabs={[pendingTab]}
        activeKey="pending:cls-1"
        totalArtifactsCount={0}
        drawerOpen={false}
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onToggleDrawer={vi.fn()}
      />,
    );

    const quietTitle = screen.getByText('Dictamen').closest('[aria-busy="true"]');
    expect(quietTitle).not.toBeNull();
    expect(quietTitle?.querySelector('.tos-live-dot')).not.toBeNull();

    rerender(
      <CanvasTabBar
        openTabs={[pendingTab, TABS[1]!]}
        activeKey="pending:cls-1"
        totalArtifactsCount={2}
        drawerOpen={false}
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onToggleDrawer={vi.fn()}
      />,
    );

    const tab = screen.getByRole('tab', { name: /Dictamen/i });
    expect(tab.getAttribute('aria-busy')).toBe('true');
    expect(tab.querySelector('.tos-live-dot')).not.toBeNull();
  });

  it('hides drawer trigger, tablist, and tab close button in single-artifact quiet mode', async () => {
    const user = userEvent.setup();
    const onCloseCanvas = vi.fn();
    render(
      <CanvasTabBar
        openTabs={[TABS[0]!]}
        activeKey="m1:dossier"
        totalArtifactsCount={1}
        drawerOpen={false}
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onToggleDrawer={vi.fn()}
        onCloseCanvas={onCloseCanvas}
      />,
    );

    expect(screen.queryByRole('button', { name: /Abrir drawer de artefactos/i })).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('button', { name: /Cerrar pestaña Dictamen/i })).toBeNull();
    expect(screen.getByText('Dictamen')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Cerrar panel de dictamen/i }));
    expect(onCloseCanvas).toHaveBeenCalledTimes(1);
  });

  it('omits role="tablist" when openTabs is empty and falls back focusability to first tab when activeKey is null', () => {
    const { rerender } = render(
      <CanvasTabBar
        openTabs={[]}
        activeKey={null}
        totalArtifactsCount={0}
        drawerOpen={false}
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onToggleDrawer={vi.fn()}
      />,
    );

    expect(screen.queryByRole('tablist')).toBeNull();

    rerender(
      <CanvasTabBar
        openTabs={TABS}
        activeKey={null}
        totalArtifactsCount={2}
        drawerOpen={false}
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onToggleDrawer={vi.fn()}
      />,
    );

    expect(screen.getByRole('tab', { name: /Dictamen/i }).getAttribute('tabindex')).toBe('0');
    expect(screen.getByRole('button', { name: 'Cerrar pestaña Dictamen' }).className).not.toContain('top-1/2');
  });

  it('does not re-observe ResizeObserver when openTabs gets a fresh array reference with unchanged signature', () => {
    const observe = vi.fn();
    const disconnect = vi.fn();
    const OriginalRO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class MockRO {
      observe = observe;
      unobserve = vi.fn();
      disconnect = disconnect;
    } as unknown as typeof ResizeObserver;

    try {
      const { rerender } = render(
        <CanvasTabBar
          openTabs={TABS.map((t) => ({ ...t }))}
          activeKey="m1:dossier"
          totalArtifactsCount={2}
          drawerOpen={false}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onToggleDrawer={vi.fn()}
        />,
      );

      const initialCalls = observe.mock.calls.length;
      expect(initialCalls).toBe(1);

      rerender(
        <CanvasTabBar
          openTabs={TABS.map((t) => ({ ...t }))}
          activeKey="m1:dossier"
          totalArtifactsCount={2}
          drawerOpen={false}
          onSelectTab={vi.fn()}
          onCloseTab={vi.fn()}
          onToggleDrawer={vi.fn()}
        />,
      );

      expect(observe).toHaveBeenCalledTimes(initialCalls);
      expect(disconnect).not.toHaveBeenCalled();
    } finally {
      globalThis.ResizeObserver = OriginalRO;
    }
  });

  it('renders + CIF, + Comparar, and + Normativa shortcuts for closed contextual artifacts', async () => {
    const user = userEvent.setup();
    const onOpenContextualKind = vi.fn();
    const barProps = {
      openTabs: [TABS[0]!],
      activeKey: 'm1:dossier',
      totalArtifactsCount: 1,
      drawerOpen: false,
      availableContextualKinds: ['calculator', 'rgi_comparator', 'regulatory_diff'] as const,
      onOpenContextualKind,
      onSelectTab: vi.fn(),
      onCloseTab: vi.fn(),
      onToggleDrawer: vi.fn(),
    };

    const { rerender } = render(<CanvasTabBar {...barProps} />);

    const cifBtn = screen.getByRole('button', { name: /\+ CIF/i });
    expect(screen.getByRole('button', { name: /\+ Comparar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\+ Normativa/i })).toBeInTheDocument();

    await user.click(cifBtn);
    expect(onOpenContextualKind).toHaveBeenCalledWith('calculator');

    rerender(<CanvasTabBar {...barProps} openTabs={TABS} />);
    expect(screen.queryByRole('button', { name: /\+ CIF/i })).toBeNull();
    expect(screen.getByRole('button', { name: /\+ Comparar/i })).toBeInTheDocument();
  });

  it('keeps drawer trigger visible whenever unopened drawer artifacts remain, even with 0 or 1 open tab', () => {
    const { rerender } = render(
      <CanvasTabBar
        openTabs={[]}
        activeKey={null}
        totalArtifactsCount={1}
        closedArtifactsCount={1}
        drawerOpen={false}
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onToggleDrawer={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /Abrir drawer de artefactos/i })).toBeInTheDocument();

    rerender(
      <CanvasTabBar
        openTabs={[TABS[1]!]}
        activeKey="m1:calculator"
        totalArtifactsCount={1}
        closedArtifactsCount={1}
        drawerOpen={false}
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onToggleDrawer={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /Abrir drawer de artefactos/i })).toBeInTheDocument();
    expect(screen.getByRole('tablist')).toBeInTheDocument();

    rerender(
      <CanvasTabBar
        openTabs={[TABS[0]!]}
        activeKey="m1:dossier"
        totalArtifactsCount={1}
        closedArtifactsCount={0}
        drawerOpen={false}
        onSelectTab={vi.fn()}
        onCloseTab={vi.fn()}
        onToggleDrawer={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /Abrir drawer de artefactos/i })).toBeNull();
  });
});
