import type { AgencyRole, JurisdictionConfig, UserProfileSettings } from '@tariffos/shared-types';
import { getJurisdictionById } from './jurisdictions';
import type { WorkspaceThread } from './types';
import type { WorkspaceSessionState } from './workspace-session-store';

export function selectActiveThread(state: Pick<WorkspaceSessionState, 'threads' | 'activeThreadId'>): WorkspaceThread | null {
  return state.threads.find((t) => t.id === state.activeThreadId) ?? null;
}

export function selectJurisdiction(state: Pick<WorkspaceSessionState, 'profile'>): JurisdictionConfig {
  return getJurisdictionById(state.profile.defaultJurisdictionId);
}

export function selectActorName(
  profile: UserProfileSettings,
  currentUser?: { userId?: string; fullName?: string; role?: AgencyRole } | null,
): string {
  if (currentUser?.userId && currentUser.userId !== 'local-owner' && currentUser.fullName) {
    return currentUser.fullName;
  }
  return profile.fullName || currentUser?.fullName || 'Operador';
}
