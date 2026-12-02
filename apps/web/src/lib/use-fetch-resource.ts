'use client';

import { useCallback, useState, useSyncExternalStore } from 'react';

export interface FetchResourceState<T> {
  data: T | null;
  loading: boolean;
}

interface InternalSnapshot<T> extends FetchResourceState<T> {
  url: string | null;
}

const IDLE_SNAPSHOT: InternalSnapshot<never> = { url: null, data: null, loading: false };
const LOADING_SNAPSHOT: InternalSnapshot<never> = {
  url: '__loading__',
  data: null,
  loading: true,
};

interface FetchResourceStore<T> {
  snapshot: InternalSnapshot<T>;
  listener: (() => void) | null;
}

function createFetchResourceStore<T>(): FetchResourceStore<T> {
  return {
    snapshot: IDLE_SNAPSHOT as InternalSnapshot<T>,
    listener: null,
  };
}

/**
 * External-store resource loader backed by `useSyncExternalStore` so components
 * fetch without `useState`/`useEffect` cascades while staying SSR- and test-safe.
 */
export function useFetchResource<T>(
  url: string | null,
  parse: (res: Response) => Promise<T | null>,
): FetchResourceState<T> {
  const [store] = useState<FetchResourceStore<T>>(createFetchResourceStore);

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      store.listener = onStoreChange;
      if (!url) {
        return () => {
          store.listener = null;
        };
      }

      let active = true;
      void fetch(url)
        .then((res) => (res.ok ? parse(res) : null))
        .catch(() => null)
        .then((data) => {
          if (!active) return;
          store.snapshot = { url, data, loading: false };
          store.listener?.();
        });

      return () => {
        active = false;
        store.listener = null;
      };
    },
    [parse, store, url],
  );

  const getSnapshot = useCallback((): FetchResourceState<T> => {
    if (!url) return IDLE_SNAPSHOT;
    if (store.snapshot.url === url) return store.snapshot;
    return LOADING_SNAPSHOT;
  }, [store, url]);

  const getServerSnapshot = useCallback(
    (): FetchResourceState<T> => (url ? LOADING_SNAPSHOT : IDLE_SNAPSHOT),
    [url],
  );

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
