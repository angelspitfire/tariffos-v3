const storageListeners = new Set<() => void>();

/** Notifies in-tab external store subscribers when funnel storage changes. */
export function notifyFunnelStorageListeners(): void {
  for (const listener of storageListeners) {
    listener();
  }
}

/** Subscribes to both same-tab mutations and cross-tab `storage` events. */
export function subscribeFunnelStorage(listener: () => void): () => void {
  storageListeners.add(listener);
  if (typeof window === 'undefined') {
    return () => {
      storageListeners.delete(listener);
    };
  }
  window.addEventListener('storage', listener);
  return () => {
    storageListeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}
