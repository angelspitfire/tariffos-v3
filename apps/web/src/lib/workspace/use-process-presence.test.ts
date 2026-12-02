import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProcessPresence } from './use-process-presence';

const mockTrack = vi.fn();
const mockUnsubscribe = vi.fn();
const mockRemoveChannel = vi.fn();
let syncHandler: (() => void) | null = null;
let subscribeHandler: ((status: string) => void) | null = null;

vi.mock('@/lib/runtime-config', () => ({
  isCloudModeEnabled: () => true,
}));

vi.mock('@/lib/supabase/client', () => ({
  createSupabaseBrowserClient: () => ({
    channel: () => ({
      on: (_type: string, _filter: unknown, cb: () => void) => {
        syncHandler = cb;
      },
      subscribe: (cb: (status: string) => void) => {
        subscribeHandler = cb;
      },
      presenceState: () => ({
        'user-2': [{ userId: 'user-2', fullName: 'Ana Pérez', initials: 'AP' }],
      }),
      track: mockTrack,
      unsubscribe: mockUnsubscribe,
    }),
    removeChannel: mockRemoveChannel,
  }),
}));

describe('useProcessPresence', () => {
  beforeEach(() => {
    syncHandler = null;
    subscribeHandler = null;
    mockTrack.mockReset();
    mockUnsubscribe.mockReset();
    mockRemoveChannel.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('subscribes, tracks peers, and unsubscribes + removes channel on unmount without post-unmount tracking', () => {
    const { result, unmount } = renderHook(() =>
      useProcessPresence({
        threadId: 'thread-1',
        currentUser: {
          userId: 'user-1',
          email: 'yo@agencia.ve',
          fullName: 'Carlos Ruiz',
          role: 'OWNER',
        },
      }),
    );

    act(() => {
      syncHandler?.();
    });
    expect(result.current).toEqual([{ userId: 'user-2', fullName: 'Ana Pérez', initials: 'AP' }]);

    unmount();
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
    expect(mockRemoveChannel).toHaveBeenCalledTimes(1);

    // Late SUBSCRIBED callback after unmount must not call track()
    subscribeHandler?.('SUBSCRIBED');
    expect(mockTrack).not.toHaveBeenCalled();
  });
});
