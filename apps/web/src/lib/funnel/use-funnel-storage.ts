'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { readMockSession, readPendingQuery, readSelectedPlan } from './funnel-storage';
import { subscribeFunnelStorage } from './funnel-storage-sync';

const getServerFalse = () => false;
const getServerNull = () => null;

const getMockSessionSnapshot = () => Boolean(readMockSession());

/** Reactive subscription to whether a mock/funnel client session exists. */
export function useHasMockSession(): boolean {
  return useSyncExternalStore(subscribeFunnelStorage, getMockSessionSnapshot, getServerFalse);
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
