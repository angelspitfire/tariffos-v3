'use client';

import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';
import { useWorkspaceShellController } from '@/lib/workspace/use-workspace-shell-controller';
import { WorkspaceToastBanner } from '../atoms/WorkspaceToastBanner';
import { WorkspaceModalsSlot } from '../molecules/WorkspaceModalsSlot';
import { WorkspaceSidebarSlot } from '../molecules/WorkspaceSidebarSlot';
import { WorkspaceMainBody } from '../organisms/WorkspaceMainBody';

export function WorkspaceSplitShell() {
  const ctrl = useWorkspaceShellController();
  const { team, ws, layout, taskBridge, signature, plan, visibleThreads, visibleActiveThread, sendToAgent, onNewThread, onSelectThread } = ctrl;

  return (
    <div className="flex h-dvh overflow-hidden bg-surface-app text-ink-primary">
      {!layout.canvasFullscreen ? (
        <WorkspaceSidebarSlot
          desktopOpen={layout.sidebarOpen}
          mobileOpen={layout.mobileDrawerOpen}
          threads={visibleThreads}
          threadsLoading={ws.threadsLoading}
          activeThreadId={visibleActiveThread?.id ?? ws.activeThreadId}
          liveTaskByThreadId={taskBridge.liveTaskByThreadId}
          agencyRole={team.role}
          profile={ws.profile}
          plan={plan}
          skuCount={ws.skuPrecedents.length}
          dashboardActive={layout.analyticsOpen}
          onToggleDesktop={() => layout.setSidebarOpen((p) => !p)}
          onCloseMobile={() => layout.setMobileDrawerOpen(false)}
          onNewThread={onNewThread}
          onSelectThread={onSelectThread}
          onDeleteThread={(id) => { taskBridge.removeSlotForThread(id); ws.deleteThread(id); }}
          onOpenDashboard={() => layout.setAnalyticsOpen((p) => !p)}
          onOpenSkuCatalog={() => layout.setSkuModalOpen(true)}
          onOpenSettings={() => layout.setSettingsModalOpen(true)}
          onChangeApprovalMode={ws.setApprovalWorkflowMode}
          onSearchRemote={(q) => void ws.searchCloudThreads(q)}
        />
      ) : null}

      <WorkspaceMainBody ctrl={ctrl} />

      <WorkspaceModalsSlot
        skuModalOpen={layout.skuModalOpen}
        filesPanelOpen={layout.filesPanelOpen}
        settingsModalOpen={layout.settingsModalOpen}
        skuPrecedents={ws.skuPrecedents}
        jurisdictionId={ws.jurisdiction.id}
        jurisdictions={JURISDICTIONS}
        messages={visibleActiveThread?.messages ?? []}
        pendingAttachments={ws.pendingAttachments}
        profile={ws.profile}
        plan={plan}
        threads={ws.threads}
        agencyRole={team.role}
        team={team}
        signaturePendingHsCode={signature.pendingHsCode}
        onSaveSignatureAndSeal={signature.save}
        onCancelSignature={signature.cancel}
        onCloseSku={() => layout.setSkuModalOpen(false)}
        onSaveSku={ws.saveSku}
        onDeleteSku={ws.deleteSku}
        onCloseFiles={() => layout.setFilesPanelOpen(false)}
        onCloseSettings={() => layout.setSettingsModalOpen(false)}
        onSaveSettings={ws.updateProfile}
        onClassify={(prompt) => void sendToAgent(prompt)}
        onClearLocalData={() => void ws.clearLocalData()}
        onToast={ws.pushToast}
      />

      <WorkspaceToastBanner toast={ws.toast} />
    </div>
  );
}
