'use client';

import { useWorkspaceShellController } from '@/lib/workspace/use-workspace-shell-controller';
import { WorkspaceToastBanner } from '../atoms/WorkspaceToastBanner';
import { CanvasActionsProvider } from '../context/CanvasActionsContext';
import { WorkspaceSessionProvider } from '../context/WorkspaceSessionContext';
import { buildCanvasActionsContext, buildWorkspaceSessionContext } from '../context/buildWorkspaceContexts';
import { WorkspaceMainBody } from '../organisms/WorkspaceMainBody';
import { WorkspaceModalsHost } from '../organisms/WorkspaceModalsHost';
import { WorkspaceSidebarHost } from '../organisms/WorkspaceSidebarHost';

export function WorkspaceSplitShell() {
  const ctrl = useWorkspaceShellController();
  const sessionValue = buildWorkspaceSessionContext(ctrl);
  const canvasValue = buildCanvasActionsContext(ctrl);

  return (
    <WorkspaceSessionProvider value={sessionValue}>
      <CanvasActionsProvider value={canvasValue}>
        <div className="flex h-dvh overflow-hidden bg-surface-app text-ink-primary">
          {!ctrl.layout.canvasFullscreen ? <WorkspaceSidebarHost /> : null}
          <WorkspaceMainBody />
          <WorkspaceModalsHost />
          <WorkspaceToastBanner toast={ctrl.ws.toast} />
        </div>
      </CanvasActionsProvider>
    </WorkspaceSessionProvider>
  );
}
