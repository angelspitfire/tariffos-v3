import { describe, expect, it } from 'vitest';
import type { A2UIDossierComponent } from '@tariffos/shared-types';
import { resolveDossierSealState, resolvePersistedDossierComponents } from './seal-state';
import type { WorkspaceMessage } from './types';

function dossier(hsCode: string, extra: Partial<A2UIDossierComponent> = {}): A2UIDossierComponent {
  return {
    type: 'dossier',
    id: `dos-${hsCode}`,
    title: 'Dictamen',
    hsCode,
    officialDescription: 'Desc',
    jurisdictionName: 'Venezuela (SENIAT)',
    rgiSteps: [],
    legalNotes: [],
    technicalSpecs: [],
    permits: [],
    reviewStatus: 'draft_ai',
    ...extra,
  };
}

function msg(id: string, comp: A2UIDossierComponent): WorkspaceMessage {
  return {
    id,
    role: 'assistant',
    text: '',
    createdAt: '2026-11-28T10:00:00Z',
    jurisdictionId: 've-seniat',
    envelope: { inlineComponents: [], canvasComponents: [comp] } as unknown as WorkspaceMessage['envelope'],
  };
}

describe('seal-state', () => {
  it('returns undefined when no dossier matches the HS code', () => {
    expect(resolveDossierSealState([msg('m1', dossier('8504.40.90.00'))], '9999.99.99.99', 'agent_decides')).toBeUndefined();
  });

  it('resolves draft status for unsealed dossiers', () => {
    expect(resolveDossierSealState([msg('m1', dossier('8504.40.90.00'))], '8504.40.90.00', 'direct_seal')?.status).toBe('draft_ai');
  });

  it('maps approval metadata and picks the LAST matching message', () => {
    const messages = [
      msg('m1', dossier('8504.40.90.00')),
      msg('m2', dossier('8504.40.90.00', {
        reviewStatus: 'approved',
        approvalMeta: { status: 'approved', updatedAt: '2026-11-28T12:00:00.000Z', approvedBy: 'Ana', brokerLicense: 'L-9' },
      })),
    ];
    expect(resolveDossierSealState(messages, '8504.40.90.00', 'agent_decides')).toEqual({
      status: 'approved',
      approvedBy: 'Ana',
      brokerLicense: 'L-9',
      approvedAt: '2026-11-28T12:00:00.000Z',
    });
    expect(resolvePersistedDossierComponents(messages, '8504.40.90.00')?.[0]).toMatchObject({ reviewStatus: 'approved' });
  });
});
