// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIDossierComponent, UserProfileSettings } from '@tariffos/shared-types';
import type { WorkspaceMessage, WorkspaceThread } from '../types';

function dossier(hsCode: string): A2UIDossierComponent {
  return {
    type: 'dossier', id: `dos-${hsCode}`, title: 'Dictamen', hsCode, officialDescription: 'Desc',
    jurisdictionName: 'Venezuela (SENIAT)', rgiSteps: [], legalNotes: [], technicalSpecs: [], permits: [], reviewStatus: 'draft_ai',
  };
}

function msg(id: string, hsCode: string): WorkspaceMessage {
  return {
    id, role: 'assistant', text: '', createdAt: '2026-11-28T10:00:00Z', jurisdictionId: 've-seniat',
    envelope: { inlineComponents: [], canvasComponents: [dossier(hsCode)] } as unknown as WorkspaceMessage['envelope'],
  };
}

const THREAD: WorkspaceThread = {
  id: 'thr-1', title: 'Proceso', jurisdictionId: 've-seniat', status: 'regular',
  messages: [msg('m-first', '8504.40.90.00'), msg('m-second', '8471.30.00.00')],
  createdAt: '2026-11-28T10:00:00Z', updatedAt: '2026-11-28T10:00:00Z',
};

const patchThreadMeta = vi.fn().mockResolvedValue(undefined);
const saveThread = vi.fn().mockResolvedValue(undefined);
let currentMode: UserProfileSettings['approvalWorkflowMode'] = 'agent_decides';

vi.mock('../persistence', () => ({
  createWorkspacePersistence: () => ({
    loadLocalBootstrap: vi.fn().mockResolvedValue({
      threads: [THREAD],
      skuPrecedents: [],
      profile: { fullName: 'Ana', brokerLicense: 'L-1', defaultJurisdictionId: 've-seniat', approvalWorkflowMode: currentMode },
    }),
    loadThreads: vi.fn().mockResolvedValue([THREAD]),
    loadSkuPrecedents: vi.fn().mockResolvedValue([]),
    loadUserProfile: vi.fn().mockResolvedValue({
      fullName: 'Ana', brokerLicense: 'L-1', defaultJurisdictionId: 've-seniat', approvalWorkflowMode: currentMode,
    }),
    saveThread,
    patchThreadMeta,
    deleteThread: vi.fn().mockResolvedValue(undefined),
    saveSkuPrecedent: vi.fn().mockResolvedValue(undefined),
    deleteSkuPrecedent: vi.fn().mockResolvedValue(undefined),
    saveUserProfile: vi.fn().mockResolvedValue(undefined),
    clearLocal: vi.fn().mockResolvedValue(undefined),
  }),
  normalizeSkuKey: (s: string) => s.trim().toUpperCase(),
}));

import { useWorkspaceState } from '../use-workspace-state';

async function setup(mode: UserProfileSettings['approvalWorkflowMode']) {
  currentMode = mode;
  saveThread.mockClear();
  const { result } = renderHook(() => useWorkspaceState());
  await waitFor(() => {
    expect(result.current.threads).toHaveLength(1);
    expect(result.current.profile.approvalWorkflowMode).toBe(mode);
  });
  act(() => {
    result.current.setActiveThreadId('thr-1');
  });
  return result;
}

describe('approveActiveDossier targeting', () => {
  it('approves only the dossier matching the target HS code and returns its approved components', async () => {
    const result = await setup('agent_decides');
    let comps: ReturnType<typeof result.current.approveActiveDossier> = null;
    act(() => {
      comps = result.current.approveActiveDossier('OWNER', { hsCode: '8504.40.90.00' });
    });

    expect(comps?.[0]).toMatchObject({ hsCode: '8504.40.90.00', reviewStatus: 'approved' });
    const saved = saveThread.mock.calls[0]?.[0] as WorkspaceThread | undefined;
    const second = saved?.messages.find((m) => m.id === 'm-second')?.envelope?.canvasComponents[0];
    expect(second).toMatchObject({ reviewStatus: 'draft_ai' });
  });

  it('returns null and does not persist when ANALYST tries to seal in always_review', async () => {
    const result = await setup('always_review');
    let res: ReturnType<typeof result.current.approveActiveDossier> = null;
    act(() => {
      res = result.current.approveActiveDossier('ANALYST', { hsCode: '8504.40.90.00' });
    });
    expect(res).toBeNull();
    expect(saveThread).not.toHaveBeenCalled();
  });
});
