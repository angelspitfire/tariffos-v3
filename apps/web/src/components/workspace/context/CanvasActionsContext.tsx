'use client';

import { createContext, useContext, type KeyboardEvent, type PointerEvent } from 'react';
import type {
  A2UICanvasComponent,
  A2UIComparisonCandidate,
  ApprovalWorkflowMode,
  CanvasTabType,
} from '@tariffos/shared-types';
import type { ThreadArtifactSummary } from '@/lib/workspace/artifact-versions';
import type { CanvasArtifactItem, CanvasArtifactKind } from '@/lib/workspace/canvas-artifacts';
import type { PendingCanvasArtifact } from '@/lib/workspace/canvas-streaming';
import type { BatchItemConfirmation } from '@/lib/workspace/types';
import type { TechnicalSpecItem } from '../molecules/MerceologicalSpecsCard';

export interface CanvasActionsContextValue {
  showCanvas: boolean;
  hasCanvas: boolean;
  isDesktopLg: boolean;
  canvasFullscreen: boolean;
  mobilePane: 'chat' | 'canvas';
  mobileCanvasLabel: 'Lote' | 'Dictamen';
  chatWidthPct: number;
  activeComponents: readonly A2UICanvasComponent[];
  activeTab: CanvasTabType;
  activeArtifactId: string | null;
  canvasArtifacts: readonly CanvasArtifactItem[];
  openTabs: readonly CanvasArtifactItem[];
  activeArtifactKey: string | null;
  activePending: PendingCanvasArtifact | null;
  unseenArtifactKeys: readonly string[];
  readyAlertCount: number;
  isGeneratingInCanvas: boolean;
  threadArtifacts: readonly ThreadArtifactSummary[];
  canConfigureApprovalPolicy: boolean;
  onSelectArtifactTab: (key: string) => void;
  onCloseArtifactTab: (key: string) => void;
  onOpenArtifactFromDrawer: (messageId: string | null, kind: CanvasArtifactKind) => void;
  onSelectTab: (tab: CanvasTabType) => void;
  onSelectArtifact: (id: string | null) => void;
  onSelectMobilePane: (pane: 'chat' | 'canvas') => void;
  onToggleFullscreen: () => void;
  onToggleFromHeader: () => void;
  onCloseCanvas: () => void;
  onStartResize: (event: PointerEvent<HTMLElement>) => void;
  onResizeKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onApproveDossier: () => void;
  onRequestDossierReview: (note: string, assignedToUserId?: string | null, targetName?: string) => void;
  onChangeWorkflowMode?: (mode: ApprovalWorkflowMode) => void;
  onReevaluateSpecs: (specs: TechnicalSpecItem[]) => void;
  onSaveSku: () => void;
  onSaveSignature: (payload: { fullName: string; brokerLicense: string; signatureDataUrl: string }) => void;
  onExportPdf: () => void;
  onConfirmBatchItem: (lineNumber: number, update: BatchItemConfirmation) => void;
  onAdoptCandidate: (candidate: A2UIComparisonCandidate) => void;
  onDecideFiscalProposal?: (proposalId: string, decision: 'approved' | 'rejected', lineNumber?: number) => boolean;
}

const CanvasActionsContext = createContext<CanvasActionsContextValue | null>(null);

export const CanvasActionsProvider = CanvasActionsContext.Provider;

export function useOptionalCanvasActions(): CanvasActionsContextValue | null {
  return useContext(CanvasActionsContext);
}

export function useCanvasActions(): CanvasActionsContextValue {
  const ctx = useContext(CanvasActionsContext);
  if (!ctx) throw new Error('useCanvasActions must be used inside CanvasActionsProvider.');
  return ctx;
}
