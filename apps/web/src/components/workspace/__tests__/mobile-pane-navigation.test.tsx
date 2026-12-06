// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIBatchManifestComponent } from '@tariffos/shared-types';
import { DEFAULT_USER_PROFILE } from '@/lib/workspace/types';
import { CanvasTabBar } from '../molecules/CanvasTabBar';
import { WorkspaceMobilePaneTabs } from '../molecules/WorkspaceMobilePaneTabs';

const BATCH_COMPONENT: A2UIBatchManifestComponent = {
  type: 'batch_manifest',
  id: 'batch-1',
  title: 'Manifiesto de Lote',
  currencyCode: 'USD',
  items: [],
};

vi.mock('@/lib/workspace/use-workspace-state', () => ({
  useWorkspaceState: () => ({
    threads: [],
    threadsLoading: false,
    activeThread: {
      id: 'thr-mobile',
      title: 'Lote móvil',
      jurisdictionId: 've-seniat',
      status: 'regular',
      createdAt: '2026-12-03T10:00:00.000Z',
      updatedAt: '2026-12-03T10:00:00.000Z',
      messages: [
        {
          id: 'm-batch',
          role: 'assistant',
          text: 'Lote',
          createdAt: '2026-12-03T10:00:00.000Z',
          jurisdictionId: 've-seniat',
          envelope: { assistantMessage: 'Lote', classificationStatus: 'classified', inlineComponents: [], canvasComponents: [BATCH_COMPONENT] },
        },
      ],
    },
    activeThreadId: 'thr-mobile',
    jurisdiction: {
      id: 've-seniat',
      country: 'Venezuela',
      countryCode: 'VE',
      authority: 'SENIAT',
      currency: 'USD',
    },
    skuPrecedents: [],
    profile: DEFAULT_USER_PROFILE,
    toast: null,
    pendingAttachments: [],
    setActiveThreadId: vi.fn(),
    setJurisdictionId: vi.fn(),
    setApprovalWorkflowMode: vi.fn(),
    updateProfile: vi.fn(),
    startNewThread: vi.fn(),
    deleteThread: vi.fn(),
    clearLocalData: vi.fn(),
    bindEveSessionId: vi.fn(),
    ingestExternalMessage: vi.fn(),
    syncChatMessages: vi.fn(),
    approveActiveDossier: vi.fn(),
    approveThreadById: vi.fn(),
    requestDossierReview: vi.fn(),
    confirmBatchItem: vi.fn(),
    adoptCandidate: vi.fn(),
    updateDossierSheet: vi.fn(),
    attachThreadBatchJob: vi.fn(),
    updateThreadClientRef: vi.fn(),
    assignThreadReviewer: vi.fn(),
    archiveThread: vi.fn(),
    selectThread: vi.fn(),
    searchCloudThreads: vi.fn(),
    saveSku: vi.fn(),
    saveSkuFromMessage: vi.fn(),
    deleteSku: vi.fn(),
    pushToast: vi.fn(),
    addFiles: vi.fn(),
    removeAttachment: vi.fn(),
    consumePendingAttachments: vi.fn(() => []),
  }),
}));

vi.mock('@/lib/workspace/use-cloud-usage', () => ({
  useCloudUsageState: () => ({ usage: null, loaded: true }),
  useCloudUsageSnapshot: () => null,
}));

vi.mock('@/lib/workspace/use-batch-job', () => ({
  useBatchJob: () => ({
    activeJob: null,
    activeJobsByFilingId: {},
    bannerState: null,
    bannerStates: [],
    attachBatchJob: vi.fn(),
    startBatchUpload: vi.fn(),
    dismissJob: vi.fn(),
  }),
}));

vi.mock('../organisms/EveThreadSurface', () => ({
  EveThreadSurface: () => <div data-testid="mock-thread-slot">Thread</div>,
}));

vi.mock('../organisms/WorkspaceSidebarHost', () => ({
  WorkspaceSidebarHost: () => <div data-testid="mock-sidebar-slot" />,
}));

vi.mock('../organisms/WorkspaceCanvasPane', async () => {
  const { useCanvasActions } = await import('../context/CanvasActionsContext');
  return {
    WorkspaceCanvasPane: () => {
      const { onCloseCanvas } = useCanvasActions();
      return (
        <div data-testid="mock-canvas-pane">
          <button type="button" onClick={onCloseCanvas} aria-label="Cerrar panel de dictamen">
            Cerrar
          </button>
        </div>
      );
    },
  };
});

import { WorkspaceSplitShell } from '../templates/WorkspaceSplitShell';

describe('Mobile Chat <-> Canvas navigation (Plan 1.3)', () => {
  it('renders dynamic canvasLabel ("Lote"), aria-current="page", and safe-area padding on WorkspaceMobilePaneTabs', () => {
    render(
      <WorkspaceMobilePaneTabs
        activePane="canvas"
        canvasLabel="Lote"
        onSelectPane={vi.fn()}
      />,
    );

    const nav = screen.getByRole('navigation', { name: /Cambiar vista móvil/i });
    expect(nav.className).toContain('env(safe-area-inset-bottom)');
    const loteBtn = screen.getByRole('button', { name: /Lote/i });
    const chatBtn = screen.getByRole('button', { name: /Tarea/i });
    expect(loteBtn).toHaveAttribute('aria-current', 'page');
    expect(loteBtn.className).toContain('min-h-11');
    expect(chatBtn.className).toContain('min-h-11');
    expect(chatBtn).not.toHaveAttribute('aria-current');
  });

  it('keeps mobile tabs outside hidden chat column, exposes #workspace-main, and preserves canvas on mobile close', async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 390 });

    render(<WorkspaceSplitShell />);

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'workspace-main');

    const loteBtn = screen.getByRole('button', { name: /Lote/i });
    await user.click(loteBtn);

    const nav = screen.getByRole('navigation', { name: /Cambiar vista móvil/i });
    // Ensure nav and persistent header stay outside any .hidden ancestor when mobilePane === 'canvas'
    expect(nav.closest('.hidden')).toBeNull();
    expect(screen.getByRole('button', { name: /Alternar historial de tareas/i }).closest('.hidden')).toBeNull();
    expect(screen.getByRole('button', { name: /Cambiar a modo/i }).closest('.hidden')).toBeNull();
    expect(screen.getByTestId('mock-thread-slot').closest('.hidden')).not.toBeNull();
    expect(loteBtn).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('mock-canvas-pane')).toBeInTheDocument();

    // Closing Canvas on mobile returns to Chat without destroying the switcher
    await user.click(screen.getByRole('button', { name: /Cerrar panel de dictamen/i }));
    expect(screen.getByRole('button', { name: /^Tarea$/i })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: /^Lote$/i })).toBeInTheDocument();
  });

  it('hides Expandir Canvas below lg when collapsed, while keeping Restaurar visible in fullscreen', () => {
    const baseProps = {
      openTabs: [],
      activeKey: null,
      totalArtifactsCount: 0,
      drawerOpen: false,
      onSelectTab: vi.fn(),
      onCloseTab: vi.fn(),
      onToggleDrawer: vi.fn(),
      onToggleFullscreen: vi.fn(),
    };

    const { rerender } = render(<CanvasTabBar {...baseProps} isFullscreen={false} />);
    const expandBtn = screen.getByRole('button', { name: /Expandir Canvas/i });
    expect(expandBtn.className).toContain('hidden');
    expect(expandBtn.className).toContain('lg:inline-flex');

    rerender(<CanvasTabBar {...baseProps} isFullscreen />);
    const restoreBtn = screen.getByRole('button', { name: /Restaurar tamaño del Canvas/i });
    expect(restoreBtn.className).toContain('inline-flex');
    expect(restoreBtn.className).not.toContain('hidden');
  });
});
