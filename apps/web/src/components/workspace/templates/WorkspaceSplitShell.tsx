'use client';

import { useWorkspaceShellController } from '@/lib/workspace/use-workspace-shell-controller';
import { WorkspaceToastBanner } from '../atoms/WorkspaceToastBanner';
import { CanvasActionsProvider } from '../context/CanvasActionsContext';
import { WorkspaceOverlayProvider } from '../context/WorkspaceOverlayContext';
import { WorkspaceSessionProvider } from '../context/WorkspaceSessionContext';
import {
  useCanvasActionsContextValue,
  useWorkspaceOverlayContextValue,
  useWorkspaceSessionContextValue,
} from '../context/buildWorkspaceContexts';
import { WorkspaceMainBody } from '../organisms/WorkspaceMainBody';
import { WorkspaceModalsHost } from '../organisms/WorkspaceModalsHost';
import { WorkspaceSidebarHost } from '../organisms/WorkspaceSidebarHost';

export function WorkspaceSplitShell() {
  const ctrl = useWorkspaceShellController();
  const sessionValue = useWorkspaceSessionContextValue(ctrl);
  const canvasValue = useCanvasActionsContextValue(ctrl);
  const overlayValue = useWorkspaceOverlayContextValue(ctrl);

  return (
    <WorkspaceSessionProvider value={sessionValue}>
      <CanvasActionsProvider value={canvasValue}>
        <WorkspaceOverlayProvider value={overlayValue}>
          <div className="haforis-landing flex h-dvh overflow-hidden bg-surface-app text-ink-primary">
            {!ctrl.layout.canvasFullscreen ? <WorkspaceSidebarHost /> : null}
            <WorkspaceMainBody />
            <WorkspaceModalsHost />
            <WorkspaceToastBanner toast={ctrl.ws.toast} />
          </div>
        </WorkspaceOverlayProvider>
      </CanvasActionsProvider>
    </WorkspaceSessionProvider>
  );
}
