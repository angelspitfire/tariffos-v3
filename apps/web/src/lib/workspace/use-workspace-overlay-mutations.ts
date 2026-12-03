'use client';

import { useCallback, type MutableRefObject } from 'react';
import type { A2UIComparisonCandidate, A2UIMerceologicalSheet } from '@tariffos/shared-types';
import { updateBatchItemInThread } from './thread-mutations';
import type { BatchItemConfirmation, WorkspaceThread, WorkspaceToast } from './types';
import {
  applyMessageCanvasMutationToThread,
  recordBatchItemConfirmationInOverlay,
  recordCandidateAdoptionInOverlay,
  recordDossierSheetEditInOverlay,
  type WorkspaceOverlayState,
} from './workspace-overlay';

interface UseWorkspaceOverlayMutationsParams {
  activeThread: WorkspaceThread | null;
  selectedCanvasMsgId: string | null;
  overlayRef: MutableRefObject<WorkspaceOverlayState>;
  persistThread: (thread: WorkspaceThread) => void;
  pushToast: (title: string, variant?: WorkspaceToast['variant']) => void;
}

/** Coordinates operator mutations on Canvas artifacts and mirrors them in the Eve-sync overlay. */
export function useWorkspaceOverlayMutations({
  activeThread,
  selectedCanvasMsgId,
  overlayRef,
  persistThread,
  pushToast,
}: UseWorkspaceOverlayMutationsParams) {
  const confirmBatchItem = useCallback(
    (lineNumber: number, update: BatchItemConfirmation, explicitMsgId?: string | null) => {
      if (!activeThread) return;
      const targetMsgId = explicitMsgId !== undefined ? explicitMsgId : selectedCanvasMsgId;
      const batchMsg = targetMsgId
        ? activeThread.messages.find((m) => m.id === targetMsgId)
        : [...activeThread.messages].reverse().find((m) => m.envelope?.canvasComponents.some((c) => c.type === 'batch_manifest'));
      if (batchMsg) {
        overlayRef.current = recordBatchItemConfirmationInOverlay(
          overlayRef.current,
          activeThread.id,
          batchMsg.id,
          lineNumber,
          update,
        );
      }
      persistThread(updateBatchItemInThread(activeThread, lineNumber, update, targetMsgId));
      pushToast(`Ítem #${lineNumber} confirmado (${update.hsCode}).`, 'success');
    },
    [activeThread, overlayRef, persistThread, pushToast, selectedCanvasMsgId],
  );

  const adoptCandidate = useCallback(
    (candidate: A2UIComparisonCandidate, explicitMsgId?: string | null) => {
      if (!activeThread) return;
      const targetMsgId = explicitMsgId !== undefined ? explicitMsgId : selectedCanvasMsgId;
      const { thread, mutatedMessageId } = applyMessageCanvasMutationToThread(activeThread, targetMsgId, {
        dossier: { adoptedCandidate: candidate },
      });
      if (!mutatedMessageId) return;
      overlayRef.current = recordCandidateAdoptionInOverlay(
        overlayRef.current,
        activeThread.id,
        mutatedMessageId,
        candidate,
      );
      persistThread(thread);
      pushToast(`Partida ${candidate.hsCode} adoptada en el dictamen.`, 'success');
    },
    [activeThread, overlayRef, persistThread, pushToast, selectedCanvasMsgId],
  );

  const updateDossierSheet = useCallback(
    (sheet: A2UIMerceologicalSheet, explicitMsgId?: string | null) => {
      if (!activeThread) return;
      const targetMsgId = explicitMsgId !== undefined ? explicitMsgId : selectedCanvasMsgId;
      const { thread, mutatedMessageId } = applyMessageCanvasMutationToThread(activeThread, targetMsgId, {
        dossier: { merceologicalSheet: sheet },
      });
      if (!mutatedMessageId) return;
      overlayRef.current = recordDossierSheetEditInOverlay(
        overlayRef.current,
        activeThread.id,
        mutatedMessageId,
        sheet,
      );
      persistThread(thread);
      pushToast('Ficha merceológica actualizada en el dictamen.', 'success');
    },
    [activeThread, overlayRef, persistThread, pushToast, selectedCanvasMsgId],
  );

  return { confirmBatchItem, adoptCandidate, updateDossierSheet };
}
