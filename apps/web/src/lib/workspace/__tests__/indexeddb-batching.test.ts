import { describe, expect, it, vi } from 'vitest';
import { IndexedDBAdapter } from '../indexeddb-adapter';
import { DualWritePersistence, type IPersistence } from '../persistence';
import type { WorkspaceThread } from '../types';

function makeThread(id: string, updatedAt = '2026-12-01T10:00:00.000Z'): WorkspaceThread {
  return {
    id,
    title: `Thread ${id}`,
    jurisdictionId: 've-seniat',
    status: 'regular',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt,
    messages: [],
  };
}

function makeStub(overrides: Partial<IPersistence> = {}): IPersistence {
  return {
    loadThreads: vi.fn<IPersistence['loadThreads']>().mockResolvedValue([]),
    saveThread: vi.fn<IPersistence['saveThread']>().mockResolvedValue(undefined),
    deleteThread: vi.fn<IPersistence['deleteThread']>().mockResolvedValue(undefined),
    loadSkuPrecedents: vi.fn<IPersistence['loadSkuPrecedents']>().mockResolvedValue([]),
    saveSkuPrecedent: vi.fn<IPersistence['saveSkuPrecedent']>().mockResolvedValue(undefined),
    deleteSkuPrecedent: vi.fn<IPersistence['deleteSkuPrecedent']>().mockResolvedValue(undefined),
    loadUserProfile: vi.fn<IPersistence['loadUserProfile']>().mockResolvedValue(null),
    saveUserProfile: vi.fn<IPersistence['saveUserProfile']>().mockResolvedValue(undefined),
    clearLocal: vi.fn<IPersistence['clearLocal']>().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('Phase 1: IndexedDB batching and O(1) getThread', () => {
  it('supports getThread and syncThreadsBatch in IndexedDBAdapter memory fallback', async () => {
    const adapter = new IndexedDBAdapter({ forceMemoryFallback: true });
    const t1 = makeThread('t-1');
    const t2 = makeThread('t-2');
    const t3 = makeThread('t-3');

    await adapter.saveThread(t1);
    expect(await adapter.getThread('t-1')).toEqual(t1);
    expect(await adapter.getThread('missing')).toBeNull();

    await adapter.syncThreadsBatch([t2, t3], ['t-1']);
    expect(await adapter.getThread('t-1')).toBeNull();
    expect(await adapter.getThread('t-2')).toEqual(t2);
    expect(await adapter.getThread('t-3')).toEqual(t3);
  });

  it('uses a single IndexedDB readwrite transaction for syncThreadsBatch', async () => {
    const putSpy = vi.fn();
    const deleteSpy = vi.fn();
    const txSpy = vi.fn(() => {
      const tx: {
        objectStore: () => { put: typeof putSpy; delete: typeof deleteSpy };
        oncomplete: (() => void) | null;
        onerror: (() => void) | null;
      } = {
        objectStore: () => ({ put: putSpy, delete: deleteSpy }),
        oncomplete: null,
        onerror: null,
      };
      queueMicrotask(() => tx.oncomplete?.());
      return tx;
    });

    vi.stubGlobal('indexedDB', { open: vi.fn() });
    try {
      const adapter = new IndexedDBAdapter();
      (adapter as unknown as { dbPromise: Promise<unknown> }).dbPromise = Promise.resolve({
        transaction: txSpy,
      });

      await adapter.syncThreadsBatch([makeThread('t-a'), makeThread('t-b')], ['t-old']);
    } finally {
      vi.unstubAllGlobals();
    }

    expect(txSpy).toHaveBeenCalledTimes(1);
    expect(txSpy).toHaveBeenCalledWith('threads', 'readwrite');
    expect(putSpy).toHaveBeenCalledTimes(2);
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });

  it('returns null on a successful IDB miss and isolates synchronous put errors in syncThreadsBatch', async () => {
    const putSpy = vi.fn((thread: WorkspaceThread) => {
      if (thread.id === 't-bad') throw new Error('DataCloneError');
    });
    const txSpy = vi.fn((_store: string, mode: string) => {
      if (mode === 'readonly') {
        const req: { result: undefined; onsuccess: (() => void) | null; onerror: (() => void) | null } = {
          result: undefined,
          onsuccess: null,
          onerror: null,
        };
        queueMicrotask(() => req.onsuccess?.());
        return { objectStore: () => ({ get: () => req }) };
      }
      const tx: {
        objectStore: () => { put: typeof putSpy; delete: ReturnType<typeof vi.fn> };
        oncomplete: (() => void) | null;
        onerror: (() => void) | null;
        onabort: (() => void) | null;
      } = {
        objectStore: () => ({ put: putSpy, delete: vi.fn() }),
        oncomplete: null,
        onerror: null,
        onabort: null,
      };
      queueMicrotask(() => tx.oncomplete?.());
      return tx;
    });

    vi.stubGlobal('indexedDB', { open: vi.fn() });
    try {
      const adapter = new IndexedDBAdapter();
      (adapter as unknown as { dbPromise: Promise<unknown> }).dbPromise = Promise.resolve({
        transaction: txSpy,
      });
      await adapter.syncThreadsBatch([makeThread('t-bad'), makeThread('t-good')], []);
      expect(putSpy).toHaveBeenCalledTimes(2);
      expect(await adapter.getThread('t-good')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('DualWritePersistence uses syncThreadsBatch on loadThreads and getThread on detail/patch', async () => {
    const t1 = makeThread('t-1');
    const t2 = makeThread('t-2');
    const stale = makeThread('t-stale');

    const syncThreadsBatch = vi.fn<NonNullable<IPersistence['syncThreadsBatch']>>().mockResolvedValue(undefined);
    const getThread = vi.fn<NonNullable<IPersistence['getThread']>>().mockResolvedValue(t1);
    const local = makeStub({
      loadThreads: vi.fn<IPersistence['loadThreads']>().mockResolvedValue([stale]),
      getThread,
      syncThreadsBatch,
    });
    const cloud = makeStub({
      loadThreads: vi.fn<IPersistence['loadThreads']>().mockResolvedValue([t1, t2]),
      loadThreadDetail: vi.fn<NonNullable<IPersistence['loadThreadDetail']>>().mockResolvedValue(null),
      patchThreadMeta: vi.fn<NonNullable<IPersistence['patchThreadMeta']>>().mockResolvedValue(undefined),
    });

    const dual = new DualWritePersistence(local, cloud);
    await dual.loadThreads();

    expect(syncThreadsBatch).toHaveBeenCalledTimes(1);
    expect(syncThreadsBatch).toHaveBeenCalledWith([t1, t2], ['t-stale']);
    expect(local.saveThread).not.toHaveBeenCalled();
    expect(local.deleteThread).not.toHaveBeenCalled();

    const detail = await dual.loadThreadDetail('t-1');
    expect(detail).toEqual(t1);
    expect(getThread).toHaveBeenCalledWith('t-1');
    expect(local.loadThreads).toHaveBeenCalledTimes(1); // Only from initial loadThreads(), not loadThreadDetail

    await dual.patchThreadMeta('t-1', { title: 'Renamed' });
    expect(getThread).toHaveBeenCalledTimes(2);
    expect(local.loadThreads).toHaveBeenCalledTimes(1);
  });
});
