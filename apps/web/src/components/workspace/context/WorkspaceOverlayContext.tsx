'use client';

import { createContext, useContext } from 'react';

export interface WorkspaceOverlayContextValue {
  skuModalOpen: boolean;
  filesPanelOpen: boolean;
  settingsModalOpen: boolean;
  signaturePendingHsCode: string | null;
}

const WorkspaceOverlayContext = createContext<WorkspaceOverlayContextValue | null>(null);

export const WorkspaceOverlayProvider = WorkspaceOverlayContext.Provider;

export function useWorkspaceOverlay(): WorkspaceOverlayContextValue {
  const ctx = useContext(WorkspaceOverlayContext);
  if (!ctx) throw new Error('useWorkspaceOverlay must be used inside WorkspaceOverlayProvider.');
  return ctx;
}
