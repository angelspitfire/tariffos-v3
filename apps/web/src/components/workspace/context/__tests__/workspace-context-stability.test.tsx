import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  useCanvasActionsContextValue,
  useWorkspaceOverlayContextValue,
  useWorkspaceSessionContextValue,
  type WorkspaceShellController,
} from '../buildWorkspaceContexts';

function makeMockController(overrides?: {
  toastTitle?: string | null;
  skuModalOpen?: boolean;
  sidebarOpen?: boolean;
}): WorkspaceShellController {
  const noop = vi.fn();
  const base = {
    team: { role: 'OWNER', members: [], loading: false, invite: noop, updateRole: noop, removeMember: noop },
    ws: {
      threads: [],
      threadsLoading: false,
      activeThreadId: null,
      jurisdiction: { id: 've-seniat', countryCode: 'VE' },
      profile: { fullName: 'Ana', brokerLicense: 'L-1' },
      skuPrecedents: [],
      pendingAttachments: [],
      activeTab: 'dossier',
      selectedCanvasMsgId: null,
      toast: overrides?.toastTitle ? { id: '1', title: overrides.toastTitle, variant: 'info' } : null,
      setJurisdictionId: noop,
      setApprovalWorkflowMode: noop,
      updateProfile: noop,
      deleteThread: noop,
      searchCloudThreads: noop,
      approveThreadById: noop,
      archiveThread: noop,
      updateThreadClientRef: noop,
      addFiles: noop,
      removeAttachment: noop,
      consumePendingAttachments: noop,
      saveSku: noop,
      deleteSku: noop,
      clearLocalData: noop,
      pushToast: noop,
      setActiveTab: noop,
      setSelectedCanvasMsgId: noop,
      approveActiveDossier: noop,
      requestDossierReview: noop,
      saveSkuFromMessage: noop,
      confirmBatchItem: noop,
      adoptCandidate: noop,
    },
    layout: {
      isDark: false,
      sidebarOpen: overrides?.sidebarOpen ?? true,
      mobileDrawerOpen: false,
      analyticsOpen: false,
      skuModalOpen: overrides?.skuModalOpen ?? false,
      filesPanelOpen: false,
      settingsModalOpen: false,
      showCanvas: false,
      canvasFullscreen: false,
      mobilePane: 'chat',
      chatWidthPct: 50,
      setSidebarOpen: noop,
      setMobileDrawerOpen: noop,
      setAnalyticsOpen: noop,
      setSkuModalOpen: noop,
      setFilesPanelOpen: noop,
      setSettingsModalOpen: noop,
      setCanvasDismissed: noop,
      setMobilePane: noop,
      setCanvasFullscreen: noop,
      handleToggleTheme: noop,
      handleStartResize: noop,
      handleResizeKeyDown: noop,
    },
    batchJob: { bannerState: null, dismissJob: noop },
    taskBridge: {
      slots: [],
      activeSlotKey: 'slot-1',
      liveTaskByThreadId: new Map(),
      backgroundTasks: [],
      removeSlotForThread: noop,
      handleSessionIdDiscovered: noop,
      handleSyncChatMessages: noop,
      reportSlotStatus: noop,
    },
    canvasCtrl: {
      activeComponents: [],
      activeArtifact: null,
      activeMessageId: null,
      canvasArtifacts: [],
      openTabs: [],
      activePending: null,
      unseenKeys: [],
      readyAlertCount: 0,
      isGeneratingInCanvas: false,
      selectTab: noop,
      closeTab: noop,
      openFromApp: noop,
      toggleFromHeader: noop,
    },
    inlineActions: {},
    signature: { pendingHsCode: null, save: noop, cancel: noop },
    plan: { planName: 'Starter' },
    readOnlyReason: null,
    presencePeers: [],
    threadsById: new Map(),
    demoThread: { id: 'demo', messages: [] },
    showDemoFallback: false,
    visibleThreads: [],
    visibleActiveThread: null,
    filesCount: 0,
    showInlineBatchBanner: false,
    threadArtifacts: [],
    hasCanvas: false,
    mobileCanvasLabel: 'Canvas',
    sendToAgent: noop,
    onNewThread: noop,
    onSelectThread: noop,
    handleSelectBackgroundTask: noop,
    handleRegisterAgentSend: noop,
    handleExportProcessPdf: noop,
    handleExportPdf: noop,
    closeCanvas: noop,
  };
  return base as unknown as WorkspaceShellController;
}

describe('Workspace context memoization & overlay isolation', () => {
  it('keeps session and canvas context references stable when only toast or modal overlay state changes', () => {
    const initialCtrl = makeMockController({ toastTitle: null, skuModalOpen: false });
    const { result, rerender } = renderHook(
      ({ ctrl }: { ctrl: WorkspaceShellController }) => ({
        session: useWorkspaceSessionContextValue(ctrl),
        canvas: useCanvasActionsContextValue(ctrl),
        overlay: useWorkspaceOverlayContextValue(ctrl),
      }),
      { initialProps: { ctrl: initialCtrl } },
    );

    const firstSession = result.current.session;
    const firstCanvas = result.current.canvas;
    const firstOverlay = result.current.overlay;

    // Simulate opening SKU modal & showing a toast while keeping all session/canvas data references identical
    const updatedCtrl = {
      ...initialCtrl,
      ws: { ...initialCtrl.ws, toast: { id: 't-2', title: 'Guardado', variant: 'success' as const } },
      layout: { ...initialCtrl.layout, skuModalOpen: true },
    } as WorkspaceShellController;

    rerender({ ctrl: updatedCtrl });

    expect(result.current.session).toBe(firstSession);
    expect(result.current.canvas).toBe(firstCanvas);
    expect(result.current.overlay).not.toBe(firstOverlay);
    expect(result.current.overlay.skuModalOpen).toBe(true);
  });
});
