'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { ClientCurrentUsageSnapshot } from '@tariffos/shared-types';
import { isCloudModeEnabled } from '@/lib/runtime-config';

const USAGE_CACHE_TTL_MS = 15_000;
const NOOP_SUBSCRIBE = () => () => {};

export interface CloudUsageState {
  usage: ClientCurrentUsageSnapshot | null;
  loaded: boolean;
}

const SERVER_USAGE_SNAPSHOT: CloudUsageState = { usage: null, loaded: false };

let sharedUsageCache: { value: ClientCurrentUsageSnapshot | null; expiresAt: number } | null = null;
let sharedUsageInFlight: Promise<ClientCurrentUsageSnapshot | null> | null = null;
let sharedSnapshot: CloudUsageState = SERVER_USAGE_SNAPSHOT;
const usageListeners = new Set<() => void>();

function notifyUsageListeners(): void {
  for (const listener of usageListeners) {
    listener();
  }
}

/** Clears the shared usage fetch cache (intended for deterministic tests). */
export function resetCloudUsageCacheForTests(): void {
  sharedUsageCache = null;
  sharedUsageInFlight = null;
  sharedSnapshot = SERVER_USAGE_SNAPSHOT;
  usageListeners.clear();
}

async function fetchSharedCloudUsage(): Promise<ClientCurrentUsageSnapshot | null> {
  const now = Date.now();
  if (sharedUsageCache && sharedUsageCache.expiresAt > now) {
    return sharedUsageCache.value;
  }
  if (sharedUsageInFlight) {
    return sharedUsageInFlight;
  }

  sharedUsageInFlight = fetch('/api/usage/current')
    .then(async (res) => {
      if (!res.ok) return null;
      const json = (await res.json()) as { usage?: ClientCurrentUsageSnapshot } | null;
      return json?.usage ?? null;
    })
    .catch(() => null)
    .then((usage) => {
      sharedUsageCache = { value: usage, expiresAt: Date.now() + USAGE_CACHE_TTL_MS };
      return usage;
    })
    .finally(() => {
      sharedUsageInFlight = null;
    });

  return sharedUsageInFlight;
}

function subscribeCloudUsage(listener: () => void): () => void {
  usageListeners.add(listener);
  void fetchSharedCloudUsage().then((usage) => {
    if (!sharedSnapshot.loaded || sharedSnapshot.usage !== usage) {
      sharedSnapshot = { usage, loaded: true };
      notifyUsageListeners();
    }
  });
  return () => {
    usageListeners.delete(listener);
  };
}

const getSharedUsageSnapshot = (): CloudUsageState => sharedSnapshot;
const getServerUsageSnapshot = (): CloudUsageState => SERVER_USAGE_SNAPSHOT;

export function useCloudUsageState(
  initial?: ClientCurrentUsageSnapshot | null,
): CloudUsageState {
  const cloudEnabled = isCloudModeEnabled();
  const isStatic = initial !== undefined || !cloudEnabled;
  const staticSnapshot = useMemo<CloudUsageState>(
    () => ({ usage: initial ?? null, loaded: true }),
    [initial],
  );
  const getStaticSnapshot = useCallback(() => staticSnapshot, [staticSnapshot]);

  return useSyncExternalStore(
    isStatic ? NOOP_SUBSCRIBE : subscribeCloudUsage,
    isStatic ? getStaticSnapshot : getSharedUsageSnapshot,
    isStatic ? getStaticSnapshot : getServerUsageSnapshot,
  );
}

export function useCloudUsageSnapshot(
  initial?: ClientCurrentUsageSnapshot | null,
): ClientCurrentUsageSnapshot | null {
  return useCloudUsageState(initial).usage;
}
