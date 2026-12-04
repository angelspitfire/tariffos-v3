'use client';

import { createContext, useContext } from 'react';
import type {
  AgencyRole,
  ApprovalWorkflowMode,
  JurisdictionConfig,
  SkuPrecedent,
  UserProfileSettings,
} from '@tariffos/shared-types';
import type { TaskSlot, UnifiedLiveTask } from '@/lib/workspace/active-task-pool';
import type { SampleBatchDocument, SampleMerchandise } from '@/lib/workspace/jurisdictions';
import type { WorkspacePlanStatus } from '@/lib/workspace/plan-status';
import type { ProcessPresencePeer } from '@/lib/workspace/use-process-presence';
import type { AgencyTeamState } from '@/lib/workspace/use-agency-team';
import type { BatchBannerState } from '@/lib/workspace/use-batch-job';
import type { WorkspaceAttachment, WorkspaceMessage, WorkspaceThread, WorkspaceToast } from '@/lib/workspace/types';
import type { InlineCardActions } from '../organisms/ThreadInlineCards';

export interface WorkspaceSessionContextValue {
  threads: readonly WorkspaceThread[];
  visibleThreads: readonly WorkspaceThread[];
  threadsById: ReadonlyMap<string, WorkspaceThread>;
  visibleActiveThread: WorkspaceThread | null;
  demoThread: WorkspaceThread;
  showDemoFallback: boolean;
  threadsLoading: boolean;
  activeThreadId: string | null;
  jurisdiction: JurisdictionConfig;
  profile: UserProfileSettings;
  plan: WorkspacePlanStatus;
  agencyRole: AgencyRole;
  team: AgencyTeamState;
  skuPrecedents: readonly SkuPrecedent[];
  pendingAttachments: readonly WorkspaceAttachment[];
  slots: readonly TaskSlot[];
  activeSlotKey: string;
  liveTaskByThreadId: ReadonlyMap<string, UnifiedLiveTask>;
  backgroundTasks: readonly UnifiedLiveTask[];
  presencePeers: readonly ProcessPresencePeer[];
  readOnlyReason: string | null;
  inlineActions: InlineCardActions;
  batchBanner: BatchBannerState | null;
  showInlineBatchBanner: boolean;
  isDark: boolean;
  sidebarOpen: boolean;
  mobileDrawerOpen: boolean;
  analyticsOpen: boolean;
  filesCount: number;
  setSidebarOpen: (updater: (prev: boolean) => boolean) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setAnalyticsOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  setSkuModalOpen: (open: boolean) => void;
  setFilesPanelOpen: (open: boolean) => void;
  setSettingsModalOpen: (open: boolean) => void;
  onToggleTheme: () => void;
  onChangeJurisdiction: (id: string) => void;
  onChangeApprovalMode: (mode: ApprovalWorkflowMode) => void;
  onUpdateProfile: (patch: Partial<UserProfileSettings>) => void;
  onNewThread: () => void;
  onSelectThread: (id: string) => void;
  onDeleteThread: (id: string) => void;
  onSearchRemote: (query: string) => void;
  onSelectBackgroundTask: (task: UnifiedLiveTask) => void;
  onAssignProcess?: (threadId: string, assignedToUserId: string | null, targetName?: string) => void;
  onMoveStatus?: (threadId: string, status: import('@tariffos/shared-types').OperationalStatus) => void;
  onRestoreProcess?: (threadId: string) => void;
  onQuickSealProcess: (threadId: string) => void;
  onExportProcessPdf: (threadId: string) => void;
  onArchiveProcess: (threadId: string) => void;
  onUpdateThreadClientRef: (threadId: string, val: string | null) => void;
  onAddFiles: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  onConsumeAttachments: () => WorkspaceAttachment[];
  onRunSample: (sample: SampleMerchandise) => void;
  onRunBatchSample: (batch: SampleBatchDocument) => void;
  onSessionIdDiscovered: (slotKey: string, sessionId: string) => void;
  onSyncChatMessages: (slotKey: string, messages: WorkspaceMessage[], latestCanvasMsgId: string | null) => void;
  onRuntimeStatus: WorkspaceThreadSlotRuntimeHandler;
  onRegisterAgentSend: (sendFn: ((text: string) => void) | null) => void;
  onDismissBatchBanner: () => void;
  onClassifyPrompt: (prompt: string) => void;
  onSaveSku: (precedent: SkuPrecedent) => void;
  onDeleteSku: (id: string) => void;
  onClearLocalData: () => void;
  onSaveSignatureAndSeal: (payload: { fullName: string; brokerLicense: string; signatureDataUrl: string }) => void;
  onCancelSignature: () => void;
  onToast: (title: string, variant?: WorkspaceToast['variant']) => void;
}

type WorkspaceThreadSlotRuntimeHandler = (
  slotKey: string,
  report: import('@/lib/workspace/active-task-pool').LiveRuntimeReport,
) => void;

const WorkspaceSessionContext = createContext<WorkspaceSessionContextValue | null>(null);

export const WorkspaceSessionProvider = WorkspaceSessionContext.Provider;

export function useOptionalWorkspaceSession(): WorkspaceSessionContextValue | null {
  return useContext(WorkspaceSessionContext);
}

export function useWorkspaceSession(): WorkspaceSessionContextValue {
  const ctx = useContext(WorkspaceSessionContext);
  if (!ctx) throw new Error('useWorkspaceSession must be used inside WorkspaceSessionProvider.');
  return ctx;
}
