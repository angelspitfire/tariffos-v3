'use client';

import { useEffect } from 'react';
import type { createWorkspacePersistence } from './persistence';
import type { WorkspaceSessionAction } from './workspace-session-store';

/** Hydrates local IndexedDB bootstrap immediately and reconciles with cloud persistence in parallel. */
export function useWorkspaceHydration(
  persistence: ReturnType<typeof createWorkspacePersistence>,
  dispatch: (action: WorkspaceSessionAction) => void,
): void {
  useEffect(() => {
    let active = true;

    const hydrateLocal = persistence.loadLocalBootstrap?.();
    if (hydrateLocal) {
      void hydrateLocal.then(({ threads, skuPrecedents, profile }) => {
        if (active) dispatch({ type: 'HYDRATE_LOCAL', threads, skuPrecedents, profile });
      });
    }

    void persistence
      .loadThreads()
      .then((threads) => {
        if (active) dispatch({ type: 'HYDRATE_CLOUD_THREADS', threads });
      })
      .catch(() => {
        if (active) dispatch({ type: 'HYDRATE_CLOUD_FAILED' });
      });

    void persistence.loadSkuPrecedents().then((skuPrecedents) => {
      if (active) dispatch({ type: 'HYDRATE_CLOUD_SKUS', skuPrecedents });
    });

    void persistence.loadUserProfile().then((profile) => {
      if (active) dispatch({ type: 'HYDRATE_CLOUD_PROFILE', profile });
    });

    return () => {
      active = false;
    };
  }, [dispatch, persistence]);
}
