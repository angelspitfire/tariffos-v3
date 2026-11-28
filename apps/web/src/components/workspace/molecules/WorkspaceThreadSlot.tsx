'use client';

import type { ReactNode } from 'react';
import type { SkuPrecedent, UserProfileSettings } from '@tariffos/shared-types';
import type { LiveRuntimeReport, TaskSlot } from '@/lib/workspace/active-task-pool';
import type { SampleBatchDocument, SampleMerchandise } from '@/lib/workspace/jurisdictions';
import type { WorkspaceAttachment, WorkspaceMessage, WorkspaceThread } from '@/lib/workspace/types';
import type { EmptyStateQueueConfig } from './EmptyStateQueueStrip';
import { EveThreadSurface } from '../organisms/EveThreadSurface';
import type { InlineCardActions } from '../organisms/ThreadInlineCards';

const EMPTY_ATTACHMENTS: WorkspaceAttachment[] = [];
const EMPTY_MESSAGES: WorkspaceMessage[] = [];
const NOOP_REGISTER_SEND = () => {};
const NOOP_CONSUME = () => EMPTY_ATTACHMENTS;

export interface WorkspaceThreadSlotProps {
  slots: readonly TaskSlot[];
  activeSlotKey: string;
  threadsById: ReadonlyMap<string, WorkspaceThread>;
  overrideMessages?: readonly WorkspaceMessage[];
  overrideEveSessionId?: string | null;
  jurisdictionId: string;
  countryCode: string;
  skuPrecedents: readonly SkuPrecedent[];
  pendingAttachments: readonly WorkspaceAttachment[];
  profile: UserProfileSettings;
  inlineActions: InlineCardActions;
  readOnlyReason: string | null;
  batchBanner?: ReactNode;
  emptyQueue?: EmptyStateQueueConfig;
  onTriggerBatchUpload?: () => void;
  onAddFiles: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  onConsumeAttachments: () => WorkspaceAttachment[];
  onRunSample: (sample: SampleMerchandise) => void;
  onRunBatchSample: (batch: SampleBatchDocument) => void;
  onUpdateProfile: (patch: Partial<UserProfileSettings>) => void;
  onSessionIdDiscovered: (slotKey: string, sessionId: string) => void;
  onSyncChatMessages: (slotKey: string, messages: WorkspaceMessage[], latestCanvasMsgId: string | null) => void;
  onRuntimeStatus: (slotKey: string, report: LiveRuntimeReport) => void;
  onRegisterAgentSend: (sendFn: ((text: string) => void) | null) => void;
  onNotifyWarning: (message: string) => void;
}

/** Keeps active and background running Eve surfaces mounted without cross-clobbering active send refs. */
export function WorkspaceThreadSlot({
  slots, activeSlotKey, threadsById, overrideMessages, overrideEveSessionId,
  jurisdictionId, countryCode, skuPrecedents, pendingAttachments, profile, inlineActions,
  readOnlyReason, batchBanner = null, emptyQueue, onTriggerBatchUpload, onAddFiles, onRemoveAttachment,
  onConsumeAttachments, onRunSample, onRunBatchSample, onUpdateProfile, onSessionIdDiscovered,
  onSyncChatMessages, onRuntimeStatus, onRegisterAgentSend, onNotifyWarning,
}: WorkspaceThreadSlotProps) {
  return (
    <>
      {slots.map((slot) => {
        const isActive = slot.slotKey === activeSlotKey;
        const thread = slot.threadId ? threadsById.get(slot.threadId) : undefined;
        const persistedMessages =
          isActive && overrideMessages ? overrideMessages : (thread?.messages ?? EMPTY_MESSAGES);
        const eveSessionId =
          isActive && overrideEveSessionId !== undefined
            ? overrideEveSessionId
            : (thread?.eveSessionId ?? slot.eveSessionId ?? null);

        return (
          <div
            key={slot.slotKey}
            data-active-thread-slot={isActive ? 'true' : undefined}
            aria-hidden={isActive ? undefined : true}
            className={isActive ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}
          >
            <EveThreadSurface
              eveSessionId={eveSessionId}
              jurisdictionId={jurisdictionId}
              countryCode={countryCode}
              approvalWorkflowMode={profile.approvalWorkflowMode}
              defaultIncoterm={profile.defaultIncoterm}
              deepMode={profile.detailLevel === 'exhaustive'}
              persistedMessages={persistedMessages}
              skuPrecedents={skuPrecedents}
              pendingAttachments={isActive ? pendingAttachments : EMPTY_ATTACHMENTS}
              profile={profile}
              inlineActions={inlineActions}
              readOnlyReason={readOnlyReason}
              batchBanner={isActive ? batchBanner : null}
              emptyQueue={isActive ? emptyQueue : undefined}
              onTriggerBatchUpload={onTriggerBatchUpload}
              onAddFiles={onAddFiles}
              onRemoveAttachment={onRemoveAttachment}
              onConsumeAttachments={isActive ? onConsumeAttachments : NOOP_CONSUME}
              onRunSample={onRunSample}
              onRunBatchSample={onRunBatchSample}
              onUpdateProfile={onUpdateProfile}
              onSessionIdDiscovered={(sid) => onSessionIdDiscovered(slot.slotKey, sid)}
              onSyncMessages={(msgs, latestId) => onSyncChatMessages(slot.slotKey, msgs, latestId)}
              onRuntimeStatus={(report) => onRuntimeStatus(slot.slotKey, report)}
              onRegisterSend={isActive ? onRegisterAgentSend : NOOP_REGISTER_SEND}
              onErrorToast={onNotifyWarning}
            />
          </div>
        );
      })}
    </>
  );
}
