import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { clearMockSession, saveMockSession } from './funnel-storage';
import { useHasActiveSession } from './use-funnel-storage';

const mockGetSession = vi.fn();
const mockUnsubscribe = vi.fn();
let authStateCallback: ((event: string, session: unknown) => void) | null = null;

vi.mock('@/lib/supabase/client', () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      getSession: mockGetSession,
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        authStateCallback = cb;
        return { data: { subscription: { unsubscribe: mockUnsubscribe } } };
      },
    },
  }),
}));

describe('useHasActiveSession', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockGetSession.mockReset();
    mockUnsubscribe.mockReset();
    authStateCallback = null;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses local mock session when cloud mode is disabled', () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUD_MODE', 'false');
    const { result } = renderHook(() => useHasActiveSession());
    expect(result.current).toBe(false);

    act(() => {
      saveMockSession({
        userId: 'local-1',
        email: 'ana@aduanas.ve',
        fullName: 'Ana',
        provider: 'email',
      });
    });
    expect(result.current).toBe(true);

    act(() => {
      clearMockSession();
    });
    expect(result.current).toBe(false);
    expect(mockGetSession).not.toHaveBeenCalled();
  });

  it('ignores stale localStorage mock session in cloud mode and tracks Supabase auth session', async () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUD_MODE', 'true');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');

    saveMockSession({
      userId: 'stale-local',
      email: 'stale@aduanas.ve',
      fullName: 'Stale',
      provider: 'email',
    });

    mockGetSession.mockResolvedValue({ data: { session: null } });

    const { result, unmount } = renderHook(() => useHasActiveSession());

    await waitFor(() => {
      expect(mockGetSession).toHaveBeenCalledTimes(1);
    });
    expect(result.current).toBe(false);

    act(() => {
      authStateCallback?.('SIGNED_IN', { user: { id: 'supa-1' } });
    });
    expect(result.current).toBe(true);

    act(() => {
      authStateCallback?.('SIGNED_OUT', null);
    });
    expect(result.current).toBe(false);

    unmount();
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  });

  it('returns true on mount in cloud mode when Supabase getSession resolves a session', async () => {
    vi.stubEnv('NEXT_PUBLIC_CLOUD_MODE', 'true');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');

    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'supa-2' } } } });

    const { result } = renderHook(() => useHasActiveSession());

    await waitFor(() => {
      expect(result.current).toBe(true);
    });
  });
});
