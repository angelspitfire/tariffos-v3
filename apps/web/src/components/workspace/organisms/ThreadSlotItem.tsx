'use client';

import { memo, useCallback, type ReactNode } from 'react';
import type { WorkspaceAttachment, WorkspaceMessage } from '@/lib/workspace/types';
import { useWorkspaceSession } from '../context/WorkspaceSessionContext';
import type { EmptyStateQueueConfig } from '../molecules/EmptyStateQueueStrip';
import { EveThreadSurface } from './EveThreadSurface';

const EMPTY_ATTACHMENTS: WorkspaceAttachment[] = [];
const NOOP_REGISTER_SEND = () => {};
const NOOP_CONSUME = () => EMPTY_ATTACHMENTS;

export interface ThreadSlotItemProps {
  slotKey: string;
  isActive: boolean;
  eveSessionId: string | null;
  persistedMessages: readonly WorkspaceMessage[];
  banner: ReactNode;
  emptyQueue?: EmptyStateQueueConfig;
}

export const ThreadSlotItem = memo(function ThreadSlotItem({
  slotKey,
  isActive,
  eveSessionId,
  persistedMessages,
  banner,
  emptyQueue,
}: ThreadSlotItemProps) {
  const s = useWorkspaceSession();
  const handleSessionId = useCallback((sid: string) => s.onSessionIdDiscovered(slotKey, sid), [s, slotKey]);
  const handleSync = useCallback(
    (msgs: WorkspaceMessage[], latestId: string | null) => s.onSyncChatMessages(slotKey, msgs, latestId),
    [s, slotKey],
  );
  const handleStatus = useCallback(
    (report: Parameters<typeof s.onRuntimeStatus>[1]) => s.onRuntimeStatus(slotKey, report),
    [s, slotKey],
  );
  const handleErrorToast = useCallback((msg: string) => s.onToast(msg, 'warning'), [s]);

  return (
    <div
      data-active-thread-slot={isActive ? 'true' : undefined}
      aria-hidden={isActive ? undefined : true}
      className={isActive ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
    >
      <EveThreadSurface
        eveSessionId={eveSessionId}
        jurisdictionId={s.jurisdiction.id}
        countryCode={s.jurisdiction.countryCode}
        approvalWorkflowMode={s.profile.approvalWorkflowMode}
        defaultIncoterm={s.profile.defaultIncoterm}
        deepMode={s.profile.detailLevel === 'exhaustive'}
        persistedMessages={persistedMessages}
        skuPrecedents={s.skuPrecedents}
        pendingAttachments={isActive ? s.pendingAttachments : EMPTY_ATTACHMENTS}
        profile={s.profile}
        inlineActions={s.inlineActions}
        readOnlyReason={s.readOnlyReason}
        batchBanner={isActive ? banner : null}
        emptyQueue={isActive ? emptyQueue : undefined}
        onAddFiles={s.onAddFiles}
        onRemoveAttachment={s.onRemoveAttachment}
        onConsumeAttachments={isActive ? s.onConsumeAttachments : NOOP_CONSUME}
        onRunSample={s.onRunSample}
        onRunBatchSample={s.onRunBatchSample}
        onUpdateProfile={s.onUpdateProfile}
        onSessionIdDiscovered={handleSessionId}
        onSyncMessages={handleSync}
        onRuntimeStatus={handleStatus}
        onRegisterSend={isActive ? s.onRegisterAgentSend : NOOP_REGISTER_SEND}
        onErrorToast={handleErrorToast}
      />
    </div>
  );
});
