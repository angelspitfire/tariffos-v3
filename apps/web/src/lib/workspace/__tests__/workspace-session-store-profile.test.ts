import { describe, expect, it } from 'vitest';
import { DEFAULT_USER_PROFILE } from '../types';
import { createInitialWorkspaceSessionState, workspaceSessionReducer } from '../workspace-session-store';

describe('workspaceSessionReducer profile hydration guard', () => {
  it('does not overwrite a newer user-updated profile when stale HYDRATE_CLOUD_PROFILE arrives', () => {
    let state = createInitialWorkspaceSessionState();
    state = workspaceSessionReducer(state, {
      type: 'UPDATE_PROFILE',
      patch: { themePreference: 'dark' },
      now: '2026-12-05T12:00:00.000Z',
    });

    state = workspaceSessionReducer(state, {
      type: 'HYDRATE_CLOUD_PROFILE',
      profile: {
        ...DEFAULT_USER_PROFILE,
        themePreference: 'light',
        updatedAt: '2026-12-01T12:00:00.000Z',
      },
    });

    expect(state.profile.themePreference).toBe('dark');
    expect(state.profileHydrated).toBe(true);
    expect(state.cloudSynced.profile).toBe(true);
  });
});
