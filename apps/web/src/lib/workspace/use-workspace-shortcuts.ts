import { useEffect } from 'react';

const DESKTOP_BREAKPOINT_PX = 1024;

export interface UseWorkspaceShortcutsOptions {
  canvasOpen: boolean;
  hasOpenModal: boolean;
  onFocusComposer: () => void;
  onNewThread: () => void;
  onCloseCanvas: () => void;
  onToggleSidebar?: () => void;
  onToggleMobileDrawer?: () => void;
}

/**
 * Global keyboard shortcuts for fast customs-brokerage navigation:
 * - Ctrl/Cmd + K: focus chat composer
 * - Ctrl/Cmd + B: toggle sidebar expanded/rail
 * - Alt + N (or Ctrl/Cmd + Shift + O): start fresh chat
 * - Escape: dismiss right-hand Canvas when no modal is open
 */
export function useWorkspaceShortcuts({
  canvasOpen,
  hasOpenModal,
  onFocusComposer,
  onNewThread,
  onCloseCanvas,
  onToggleSidebar,
  onToggleMobileDrawer,
}: UseWorkspaceShortcutsOptions): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (mod && key === 'k') {
        event.preventDefault();
        onFocusComposer();
        return;
      }
      if (mod && key === 'b' && !event.shiftKey && !event.altKey && onToggleSidebar) {
        event.preventDefault();
        if (window.innerWidth < DESKTOP_BREAKPOINT_PX && onToggleMobileDrawer) {
          onToggleMobileDrawer();
        } else {
          onToggleSidebar();
        }
        return;
      }
      if ((event.altKey && key === 'n') || (mod && event.shiftKey && key === 'o')) {
        event.preventDefault();
        onNewThread();
        return;
      }
      if (event.key === 'Escape' && canvasOpen && !hasOpenModal) {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.defaultPrevented) return;
        if (document.querySelector('[role="dialog"], dialog[open], [data-workspace-dialog="open"]')) return;
        onCloseCanvas();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canvasOpen, hasOpenModal, onCloseCanvas, onFocusComposer, onNewThread, onToggleMobileDrawer, onToggleSidebar]);
}
