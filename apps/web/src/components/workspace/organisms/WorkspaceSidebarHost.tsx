'use client';

import { memo, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceDialogShell } from '../atoms/WorkspaceDialogShell';
import { useWorkspaceSession } from '../context/WorkspaceSessionContext';
import { useCloseOnDesktopBreakpoint } from '../hooks/use-close-on-desktop-breakpoint';
import { ThreadSidebar } from './ThreadSidebar';

/** Renders the persistent desktop sidebar (expanded or rail) and the mobile slide-over drawer. */
export const WorkspaceSidebarHost = memo(function WorkspaceSidebarHost() {
  const router = useRouter();
  const s = useWorkspaceSession();
  const closeMobile = useCallback(() => s.setMobileDrawerOpen(false), [s.setMobileDrawerOpen]);

  useCloseOnDesktopBreakpoint(s.mobileDrawerOpen, closeMobile);

  useEffect(() => {
    if (!s.mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented || document.querySelector('[aria-label="Menú de cuenta"]')) return;
        e.preventDefault();
        s.setMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [s.mobileDrawerOpen, s.setMobileDrawerOpen]);

  const activeId = s.visibleActiveThread?.id ?? s.activeThreadId;
  const shared = {
    threads: s.visibleThreads,
    threadsLoading: s.threadsLoading,
    activeThreadId: activeId,
    liveTaskByThreadId: s.liveTaskByThreadId,
    agencyRole: s.agencyRole,
    profile: s.profile,
    plan: s.plan,
    skuCount: s.skuPrecedents.length,
    dashboardActive: s.analyticsOpen,
    onDeleteThread: s.onDeleteThread,
    onOpenSettings: () =>
      router.push(activeId ? `/app/settings?thread=${encodeURIComponent(activeId)}` : '/app/settings'),
    onChangeApprovalMode: s.onChangeApprovalMode,
    onSearchRemote: s.onSearchRemote,
  };
  const openDashboard = () => s.setAnalyticsOpen((p) => !p);
  const openSkuCatalog = () => s.setSkuModalOpen(true);

  return (
    <>
      <div className="hidden h-full lg:block">
        <ThreadSidebar
          {...shared}
          open={s.sidebarOpen}
          onToggle={() => s.setSidebarOpen((p) => !p)}
          onNewThread={s.onNewThread}
          onSelectThread={s.onSelectThread}
          onOpenDashboard={openDashboard}
          onOpenSkuCatalog={openSkuCatalog}
        />
      </div>

      <WorkspaceDialogShell
        open={s.mobileDrawerOpen}
        onClose={closeMobile}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.querySelector<HTMLElement>('[data-workspace-sidebar-launcher="true"]')?.focus();
        }}
        label="Tareas de despacho"
        variant="drawer"
        side="left"
        maxWidthClassName="w-auto max-w-[85vw]"
        overlayClassName="lg:hidden"
        contentClassName="lg:hidden border-none bg-transparent shadow-2xl"
        onEscapeKeyDown={(e) => {
          if (document.querySelector('[aria-label="Menú de cuenta"]')) e.preventDefault();
        }}
      >
        <ThreadSidebar
          {...shared}
          open
          drawer
          onToggle={closeMobile}
          onNewThread={() => { s.onNewThread(); closeMobile(); }}
          onSelectThread={(id) => { s.onSelectThread(id); closeMobile(); }}
          onOpenDashboard={() => { openDashboard(); closeMobile(); }}
          onOpenSkuCatalog={() => { openSkuCatalog(); closeMobile(); }}
        />
      </WorkspaceDialogShell>
    </>
  );
});
