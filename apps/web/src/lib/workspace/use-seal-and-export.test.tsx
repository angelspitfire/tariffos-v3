// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { A2UICanvasComponent, UserProfileSettings } from '@tariffos/shared-types';
import { TRIAL_SEAL_BLOCKED_REASON } from './plan-status';
import { useSealAndExport } from './use-seal-and-export';
import { useWorkspaceThreadActions } from './use-workspace-thread-actions';
import type { WorkspaceMessage } from './types';
import type { useWorkspaceState } from './use-workspace-state';

const COMPS = [{ type: 'dossier', id: 'd1', hsCode: '8504.40.90.00' }] as unknown as A2UICanvasComponent[];

function setup(signature?: string, approveResult: A2UICanvasComponent[] | null = COMPS) {
  const approveDossier = vi.fn(() => approveResult);
  const updateProfile = vi.fn();
  const exportPdf = vi.fn();
  const profile = { fullName: 'Ana', brokerLicense: 'L-1', brokerSignatureDataUrl: signature } as UserProfileSettings;
  const { result } = renderHook(() =>
    useSealAndExport({ profile, role: 'OWNER', approveDossier, updateProfile, pushToast: vi.fn(), exportPdf }),
  );
  return { result, approveDossier, updateProfile, exportPdf };
}

describe('useSealAndExport', () => {
  it('asks for a signature once when none is saved and does not seal yet', () => {
    const { result, approveDossier } = setup(undefined);
    act(() => result.current.sealAndExport('8504.40.90.00'));
    expect(result.current.pendingSignatureHsCode).toBe('8504.40.90.00');
    expect(approveDossier).not.toHaveBeenCalled();
  });

  it('seals and exports the approved components in one step when signature exists', () => {
    const { result, approveDossier, exportPdf } = setup('data:image/png;base64,AA');
    act(() => result.current.sealAndExport('8504.40.90.00'));
    expect(approveDossier).toHaveBeenCalledWith('OWNER', { hsCode: '8504.40.90.00' });
    expect(exportPdf).toHaveBeenCalledWith(COMPS, expect.objectContaining({ fullName: 'Ana' }), expect.any(Function));
  });

  it('does not export when sealing is blocked', () => {
    const { result, exportPdf } = setup('data:image/png;base64,AA', null);
    act(() => result.current.sealAndExport('8504.40.90.00'));
    expect(exportPdf).not.toHaveBeenCalled();
  });

  it('saves the signature, then seals and exports the pending dossier', () => {
    const { result, updateProfile, approveDossier, exportPdf } = setup(undefined);
    act(() => result.current.sealAndExport('8504.40.90.00'));
    act(() => result.current.saveSignatureAndSeal({ fullName: 'Ana P', brokerLicense: 'L-2', signatureDataUrl: 'data:image/png;base64,BB' }));
    expect(updateProfile).toHaveBeenCalledWith({ fullName: 'Ana P', brokerLicense: 'L-2', brokerSignatureDataUrl: 'data:image/png;base64,BB' });
    expect(approveDossier).toHaveBeenCalledWith('OWNER', { hsCode: '8504.40.90.00' });
    expect(exportPdf).toHaveBeenCalledWith(COMPS, expect.objectContaining({ brokerSignatureDataUrl: 'data:image/png;base64,BB' }), expect.any(Function));
    expect(result.current.pendingSignatureHsCode).toBeNull();
  });

  it('blocks official dossier sealing on trial accounts and notifies with TRIAL_SEAL_BLOCKED_REASON', () => {
    const approveActiveDossier = vi.fn();
    const pushToast = vi.fn();
    const ws = {
      profile: {
        fullName: 'Ana',
        brokerLicense: 'L-1',
        brokerSignatureDataUrl: 'data:image/png;base64,AA',
        approvalWorkflowMode: 'agent_decides',
      },
      approveActiveDossier,
      updateProfile: vi.fn(),
      pushToast,
      saveSkuFromMessage: vi.fn(),
    } as unknown as ReturnType<typeof useWorkspaceState>;

    const msg = {
      id: 'm1',
      role: 'assistant',
      text: '',
      createdAt: new Date().toISOString(),
      jurisdictionId: 've-seniat',
      envelope: {
        workflowState: 'classified',
        inlineComponents: [{ type: 'verdict', hsCode: '8504.40.90.00' }],
        canvasComponents: [],
      },
    } as unknown as WorkspaceMessage;

    const { result } = renderHook(() =>
      useWorkspaceThreadActions({
        ws,
        role: 'OWNER',
        activeMessages: [msg],
        readOnlyReason: null,
        isTrialPlan: true,
        showCanvasFor: vi.fn(),
        sendToAgent: vi.fn(),
        handleExportPdf: vi.fn(),
      }),
    );

    expect(result.current.inlineActions.canSeal).toBe(false);
    act(() => result.current.inlineActions.onSealAndExport?.(msg, '8504.40.90.00'));
    expect(approveActiveDossier).not.toHaveBeenCalled();
    expect(pushToast).toHaveBeenCalledWith(TRIAL_SEAL_BLOCKED_REASON, 'info');
  });
});
