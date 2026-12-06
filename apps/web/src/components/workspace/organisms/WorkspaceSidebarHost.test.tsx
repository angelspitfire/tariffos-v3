// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_PROFILE } from '@/lib/workspace/types';
import { computePlanStatus } from '@/lib/workspace/plan-status';
import type { WorkspaceSessionContextValue } from '../context/WorkspaceSessionContext';
import { WorkspaceSidebarHost } from './WorkspaceSidebarHost';

const { mockUseWorkspaceSession } = vi.hoisted(() => ({
  mockUseWorkspaceSession: vi.fn(),
}));

vi.mock('../context/WorkspaceSessionContext', () => ({
  useWorkspaceSession: () => mockUseWorkspaceSession(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

afterEach(cleanup);

describe('WorkspaceSidebarHost mobile drawer', () => {
  it('lets Escape close an open account menu before dismissing the drawer', () => {
    const setMobileDrawerOpen = vi.fn();
    mockUseWorkspaceSession.mockReturnValue({
      visibleThreads: [],
      threadsLoading: false,
      visibleActiveThread: null,
      activeThreadId: null,
      liveTaskByThreadId: new Map(),
      agencyRole: 'OWNER',
      profile: DEFAULT_USER_PROFILE,
      plan: computePlanStatus([], 'trial'),
      skuPrecedents: [],
      analyticsOpen: false,
      onDeleteThread: vi.fn(),
      setSettingsModalOpen: vi.fn(),
      onChangeApprovalMode: vi.fn(),
      onSearchRemote: vi.fn(),
      mobileDrawerOpen: true,
      setMobileDrawerOpen,
      sidebarOpen: true,
      setSidebarOpen: vi.fn(),
      onNewThread: vi.fn(),
      onSelectThread: vi.fn(),
      setAnalyticsOpen: vi.fn(),
      setSkuModalOpen: vi.fn(),
    } as unknown as WorkspaceSessionContextValue);

    render(<WorkspaceSidebarHost />);
    const drawerDialog = screen.getByRole('dialog', { name: /Tareas de despacho/i });
    expect(drawerDialog).toHaveAttribute('aria-modal', 'true');
    expect(drawerDialog.className).toContain('overscroll-contain');

    fireEvent.click(screen.getAllByRole('button', { name: /Cuenta y ajustes/i }).at(-1)!);

    act(() => fireEvent.keyDown(window, { key: 'Escape' }));

    expect(screen.queryByLabelText(/Menú de cuenta/i)).not.toBeInTheDocument();
    expect(setMobileDrawerOpen).not.toHaveBeenCalled();

    act(() => fireEvent.keyDown(window, { key: 'Escape' }));
    expect(setMobileDrawerOpen).toHaveBeenCalledWith(false);
  });
});
