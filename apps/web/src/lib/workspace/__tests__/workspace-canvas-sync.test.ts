// @vitest-environment jsdom
import type { Dispatch, SetStateAction } from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIDossierComponent, UserProfileSettings } from '@tariffos/shared-types';
import { useWorkspaceCanvasController } from '../use-workspace-canvas-controller';
import { useWorkspaceProcessActions } from '../use-workspace-process-actions';
import type { IPersistence } from '../persistence';
import type { WorkspaceMessage, WorkspaceThread } from '../types';

function makeDossier(hsCode: string): A2UIDossierComponent {
  return {
    type: 'dossier',
    id: `dos-${hsCode}`,
    title: `Dictamen ${hsCode}`,
    hsCode,
    officialDescription: `Desc ${hsCode}`,
    jurisdictionName: 'Venezuela (SENIAT)',
    rgiSteps: [],
    legalNotes: [],
    technicalSpecs: [],
    permits: [],
    reviewStatus: 'draft_ai',
  };
}

function makeAssistantMsg(id: string, hsCode: string): WorkspaceMessage {
  return {
    id,
    role: 'assistant',
    text: `Res ${hsCode}`,
    createdAt: '2026-12-02T10:00:00Z',
    jurisdictionId: 've-seniat',
    envelope: {
      assistantMessage: 'Listo',
      classificationStatus: 'classified',
      inlineComponents: [],
      canvasComponents: [makeDossier(hsCode)],
    },
  };
}

describe('useWorkspaceCanvasController + approveActiveDossier single source of truth', () => {
  it('syncs selectedCanvasMsgId when switching to Tab #1 and seals ONLY Tab #1', () => {
    const messages = [makeAssistantMsg('msg-tab-1', '8504.40.90.00'), makeAssistantMsg('msg-tab-2', '8471.30.00.00')];
    let currentThread: WorkspaceThread = {
      id: 'thr-1',
      title: 'Multi-tab',
      jurisdictionId: 've-seniat',
      status: 'regular',
      messages,
      createdAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z',
    };

    const setSelectedCanvasMsgId = vi.fn<Dispatch<SetStateAction<string | null>>>();
    const persistThread = vi.fn<(next: WorkspaceThread) => void>((next) => {
      currentThread = next;
    });
    const profile = {
      fullName: 'Lucía Broker',
      brokerLicense: 'SENIAT-11',
      approvalWorkflowMode: 'agent_decides',
    } as UserProfileSettings;

    const { result, rerender } = renderHook(
      ({ selectedMsgId }: { selectedMsgId: string | null }) => {
        const canvas = useWorkspaceCanvasController({
          threadId: 'thr-1',
          messages: currentThread.messages,
          fallbackComponents: currentThread.messages[1]!.envelope!.canvasComponents,
          canvasVisible: true,
          autoOpenCanvas: true,
          onOpenCanvas: vi.fn(),
          onCloseCanvas: vi.fn(),
          setSelectedCanvasMsgId,
          setActiveTab: vi.fn(),
          pushToast: vi.fn(),
        });
        const actions = useWorkspaceProcessActions({
          persistence: { patchThreadMeta: vi.fn().mockResolvedValue(undefined) } as unknown as IPersistence,
          threadsRef: { current: [currentThread] },
          activeThreadIdRef: { current: 'thr-1' },
          selectedCanvasMsgId: selectedMsgId,
          profile,
          setThreads: vi.fn(),
          setActiveThreadId: vi.fn(),
          setSelectedCanvasMsgId,
          persistThread,
          pushToast: vi.fn(),
        });
        return { canvas, actions };
      },
      { initialProps: { selectedMsgId: 'msg-tab-2' as string | null } },
    );

    const tab1 = result.current.canvas.canvasArtifacts.find((a) => a.messageId === 'msg-tab-1' && a.kind === 'dossier');
    expect(tab1).toBeTruthy();

    act(() => {
      result.current.canvas.selectTab(tab1!.key);
    });

    expect(setSelectedCanvasMsgId).toHaveBeenCalledWith('msg-tab-1');
    expect(result.current.canvas.activeMessageId).toBe('msg-tab-1');

    rerender({ selectedMsgId: result.current.canvas.activeMessageId });

    act(() => {
      result.current.actions.approveActiveDossier('OWNER', { msgId: result.current.canvas.activeMessageId });
    });

    const sealed1 = currentThread.messages[0]?.envelope?.canvasComponents[0];
    const untouched2 = currentThread.messages[1]?.envelope?.canvasComponents[0];
    expect(sealed1).toMatchObject({ hsCode: '8504.40.90.00', reviewStatus: 'approved' });
    expect(untouched2).toMatchObject({ hsCode: '8471.30.00.00', reviewStatus: 'draft_ai' });
  });
});
