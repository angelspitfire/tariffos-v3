// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIDossierComponent, UserProfileSettings } from '@tariffos/shared-types';
import { useWorkspaceCanvasController } from '../use-workspace-canvas-controller';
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

const initialThread: WorkspaceThread = {
  id: 'thr-1',
  title: 'Multi-tab',
  jurisdictionId: 've-seniat',
  status: 'regular',
  messages: [makeAssistantMsg('msg-tab-1', '8504.40.90.00'), makeAssistantMsg('msg-tab-2', '8471.30.00.00')],
  createdAt: '2026-12-02T10:00:00Z',
  updatedAt: '2026-12-02T10:00:00Z',
};

const saveThread = vi.fn().mockResolvedValue(undefined);

vi.mock('../persistence', () => ({
  createWorkspacePersistence: () => ({
    loadLocalBootstrap: vi.fn().mockResolvedValue({
      threads: [initialThread],
      skuPrecedents: [],
      profile: {
        fullName: 'Lucía Broker',
        brokerLicense: 'SENIAT-11',
        defaultJurisdictionId: 've-seniat',
        approvalWorkflowMode: 'agent_decides',
      } as UserProfileSettings,
    }),
    loadThreads: vi.fn().mockResolvedValue([initialThread]),
    loadSkuPrecedents: vi.fn().mockResolvedValue([]),
    loadUserProfile: vi.fn().mockResolvedValue({
      fullName: 'Lucía Broker',
      brokerLicense: 'SENIAT-11',
      defaultJurisdictionId: 've-seniat',
      approvalWorkflowMode: 'agent_decides',
    }),
    saveThread,
    patchThreadMeta: vi.fn().mockResolvedValue(undefined),
    deleteThread: vi.fn().mockResolvedValue(undefined),
    saveSkuPrecedent: vi.fn().mockResolvedValue(undefined),
    deleteSkuPrecedent: vi.fn().mockResolvedValue(undefined),
    saveUserProfile: vi.fn().mockResolvedValue(undefined),
    clearLocal: vi.fn().mockResolvedValue(undefined),
  }),
  normalizeSkuKey: (s: string) => s.trim().toUpperCase(),
}));

import { useWorkspaceState } from '../use-workspace-state';

describe('useWorkspaceCanvasController + approveActiveDossier single source of truth', () => {
  it('uses CanvasTabs activeMessageId as single truth when switching to Tab #1 and seals ONLY Tab #1', async () => {
    const { result } = renderHook(() => {
      const ws = useWorkspaceState();
      const canvas = useWorkspaceCanvasController({
        threadId: ws.activeThreadId,
        messages: ws.activeThread?.messages ?? [],
        fallbackComponents: ws.activeThread?.messages[1]?.envelope?.canvasComponents ?? [],
        canvasVisible: true,
        autoOpenCanvas: true,
        onOpenCanvas: vi.fn(),
        onCloseCanvas: vi.fn(),
        pushToast: ws.pushToast,
      });
      return { ws, canvas };
    });

    await waitFor(() => expect(result.current.ws.threads).toHaveLength(1));
    act(() => result.current.ws.setActiveThreadId('thr-1'));

    const tab1 = result.current.canvas.canvasArtifacts.find((a) => a.messageId === 'msg-tab-1' && a.kind === 'dossier');
    expect(tab1).toBeTruthy();

    act(() => {
      result.current.canvas.selectTab(tab1!.key);
    });
    expect(result.current.canvas.activeMessageId).toBe('msg-tab-1');

    act(() => {
      result.current.ws.approveActiveDossier('OWNER', { msgId: result.current.canvas.activeMessageId });
    });

    const sealed1 = result.current.ws.activeThread?.messages[0]?.envelope?.canvasComponents[0];
    const untouched2 = result.current.ws.activeThread?.messages[1]?.envelope?.canvasComponents[0];
    expect(sealed1).toMatchObject({ hsCode: '8504.40.90.00', reviewStatus: 'approved' });
    expect(untouched2).toMatchObject({ hsCode: '8471.30.00.00', reviewStatus: 'draft_ai' });
  });
});
