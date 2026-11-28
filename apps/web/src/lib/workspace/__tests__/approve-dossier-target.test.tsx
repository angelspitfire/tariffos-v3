// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { A2UIDossierComponent, UserProfileSettings } from '@tariffos/shared-types';
import type { IPersistence } from '../persistence';
import type { WorkspaceMessage, WorkspaceThread } from '../types';
import { useWorkspaceProcessActions } from '../use-workspace-process-actions';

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

function setup(mode: UserProfileSettings['approvalWorkflowMode']) {
  const persistThread = vi.fn<(t: WorkspaceThread) => void>();
  const pushToast = vi.fn();
  const profile = { fullName: 'Ana', brokerLicense: 'L-1', approvalWorkflowMode: mode } as UserProfileSettings;
  const { result } = renderHook(() =>
    useWorkspaceProcessActions({
      persistence: { patchThreadMeta: vi.fn().mockResolvedValue(undefined) } as unknown as IPersistence,
      threadsRef: { current: [THREAD] },
      activeThreadIdRef: { current: 'thr-1' },
      selectedCanvasMsgId: null,
      profile,
      setThreads: vi.fn(),
      setActiveThreadId: vi.fn(),
      setSelectedCanvasMsgId: vi.fn(),
      persistThread,
      pushToast,
    }),
  );
  return { result, persistThread, pushToast };
}

describe('approveActiveDossier targeting', () => {
  it('approves only the dossier matching the target HS code and returns its approved components', () => {
    const { result, persistThread } = setup('agent_decides');
    const comps = result.current.approveActiveDossier('OWNER', { hsCode: '8504.40.90.00' });

    expect(comps?.[0]).toMatchObject({ hsCode: '8504.40.90.00', reviewStatus: 'approved' });
    const saved = persistThread.mock.calls[0]?.[0];
    const second = saved?.messages.find((m) => m.id === 'm-second')?.envelope?.canvasComponents[0];
    expect(second).toMatchObject({ reviewStatus: 'draft_ai' });
  });

  it('returns null and does not persist when ANALYST tries to seal in always_review', () => {
    const { result, persistThread } = setup('always_review');
    expect(result.current.approveActiveDossier('ANALYST', { hsCode: '8504.40.90.00' })).toBeNull();
    expect(persistThread).not.toHaveBeenCalled();
  });
});
