'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { readMockSession, readPendingQuery, readSelectedPlan } from './funnel-storage';
import { subscribeFunnelStorage } from './funnel-storage-sync';

const getServerFalse = () => false;
const getServerNull = () => null;

const getMockSessionSnapshot = () => Boolean(readMockSession());

/** Reactive subscription to whether a mock/funnel client session exists. */
export function useHasMockSession(): boolean {
  return useSyncExternalStore(subscribeFunnelStorage, getMockSessionSnapshot, getServerFalse);
}

/**
 * Reactive session indicator for public/funnel surfaces.
 * In cloud mode, tracks the real Supabase Auth session (never trusting stale localStorage mock sessions).
 * In offline/local mode, tracks the local funnel mock session.
 */
export function useHasActiveSession(): boolean {
  const cloudMode = isCloudModeEnabled();
  const hasMockSession = useHasMockSession();
  const [hasCloudSession, setHasCloudSession] = useState(false);

  useEffect(() => {
    if (!cloudMode) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    try {
      const supabase = createSupabaseBrowserClient();
      void supabase.auth
        .getSession()
        .then(({ data }) => {
          if (active) setHasCloudSession(Boolean(data.session));
        })
        .catch(() => {
          if (active) setHasCloudSession(false);
        });

      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (active) setHasCloudSession(Boolean(session));
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      if (active) setHasCloudSession(false);
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [cloudMode]);

  return cloudMode ? hasCloudSession : hasMockSession;
}

/** Reactive subscription to the landing-captured pending query. */
export function usePendingQuerySnapshot(): string | null {
  return useSyncExternalStore(subscribeFunnelStorage, readPendingQuery, getServerNull);
}

/** Reactive subscription to the persisted onboarding plan ID. */
export function useSelectedPlanId(fallback = 'pilot'): string {
  const getSnapshot = useCallback(
    () => readSelectedPlan()?.planId ?? fallback,
    [fallback],
  );
  const getServerSnapshot = useCallback(() => fallback, [fallback]);
  return useSyncExternalStore(subscribeFunnelStorage, getSnapshot, getServerSnapshot);
}
