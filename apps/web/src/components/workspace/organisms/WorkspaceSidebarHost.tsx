'use client';

import { memo, useEffect } from 'react';
import { useWorkspaceSession } from '../context/WorkspaceSessionContext';
import { ThreadSidebar } from './ThreadSidebar';

/** Renders the persistent desktop sidebar (expanded or rail) and the mobile slide-over drawer. */
export const WorkspaceSidebarHost = memo(function WorkspaceSidebarHost() {
  const s = useWorkspaceSession();
  const closeMobile = () => s.setMobileDrawerOpen(false);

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

  const shared = {
    threads: s.visibleThreads,
    threadsLoading: s.threadsLoading,
    activeThreadId: s.visibleActiveThread?.id ?? s.activeThreadId,
    liveTaskByThreadId: s.liveTaskByThreadId,
    agencyRole: s.agencyRole,
    profile: s.profile,
    plan: s.plan,
    skuCount: s.skuPrecedents.length,
    dashboardActive: s.analyticsOpen,
    onDeleteThread: s.onDeleteThread,
    onOpenSettings: () => s.setSettingsModalOpen(true),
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

      {s.mobileDrawerOpen ? (
        <div
          aria-label="Tareas de despacho"
          className="fixed inset-0 z-40 flex lg:hidden"
        >
          <div className="h-full shadow-2xl">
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
          </div>
          <button
            type="button"
            aria-label="Cerrar historial"
            onClick={closeMobile}
            className="flex-1 bg-slate-950/40 backdrop-blur-[1px]"
          />
        </div>
      ) : null}
    </>
  );
});
