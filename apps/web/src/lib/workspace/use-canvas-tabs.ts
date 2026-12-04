'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  resolveDefaultOpenKeys,
  toPendingCanvasArtifactItem,
  type CanvasArtifactItem,
  type CanvasArtifactKind,
} from './canvas-artifacts';
import type { PendingCanvasArtifact } from './canvas-streaming';

interface UseCanvasTabsParams {
  threadId: string | null;
  artifacts: readonly CanvasArtifactItem[];
  pendingArtifacts?: readonly PendingCanvasArtifact[];
  canvasVisible: boolean;
  autoOpenCanvas: boolean;
  onOpenCanvas: () => void;
  onAllTabsClosed: () => void;
  onArtifactReadyAlert?: (artifact: CanvasArtifactItem) => void;
}

interface TabState {
  openKeys: string[];
  activeKey: string | null;
  unseenKeys: string[];
}

function initialTabState(
  artifacts: readonly CanvasArtifactItem[],
  pendingArtifacts: readonly PendingCanvasArtifact[] = [],
): TabState {
  const openKeys = resolveDefaultOpenKeys(artifacts);
  const openSet = new Set(openKeys);
  for (const p of pendingArtifacts) if (!openSet.has(p.key)) { openSet.add(p.key); openKeys.push(p.key); }
  const latestPending = pendingArtifacts[pendingArtifacts.length - 1];
  return { openKeys, activeKey: latestPending?.key ?? openKeys[0] ?? null, unseenKeys: [] };
}

/**
 * Manages closeable Canvas tabs (including live streaming pending tabs) per thread
 * and emits ready alerts whenever a new artifact finishes generating.
 */
export function useCanvasTabs({
  threadId, artifacts, pendingArtifacts = [], canvasVisible, autoOpenCanvas,
  onOpenCanvas, onAllTabsClosed, onArtifactReadyAlert,
}: UseCanvasTabsParams) {
  const [state, setState] = useState<TabState>(() => initialTabState(artifacts, pendingArtifacts));
  const stateRef = useRef(state);
  const syncedThreadRef = useRef<string | null>(threadId);
  const knownMsgIdsRef = useRef<Set<string> | null>(null);
  const knownPendingKeysRef = useRef<Set<string>>(new Set());
  const callbacksRef = useRef({ onOpenCanvas, onAllTabsClosed, onArtifactReadyAlert });
  useEffect(() => {
    callbacksRef.current = { onOpenCanvas, onAllTabsClosed, onArtifactReadyAlert };
  });

  const commitState = useCallback((next: TabState | ((prev: TabState) => TabState)) => {
    const resolved = typeof next === 'function' ? next(stateRef.current) : next;
    if (resolved === stateRef.current) return;
    stateRef.current = resolved;
    setState(resolved);
  }, []);

  useEffect(() => {
    const validKeys = new Set([...artifacts.map((a) => a.key), ...pendingArtifacts.map((p) => p.key)]);
    if (threadId !== syncedThreadRef.current) {
      syncedThreadRef.current = threadId;
      knownMsgIdsRef.current = new Set(artifacts.map((a) => a.messageId));
      knownPendingKeysRef.current = new Set(pendingArtifacts.map((p) => p.key));
      commitState(initialTabState(artifacts, pendingArtifacts));
      return;
    }

    if (knownMsgIdsRef.current === null) {
      knownMsgIdsRef.current = new Set(artifacts.map((a) => a.messageId));
    }
    const knownMsgIds = knownMsgIdsRef.current;
    const arrived = artifacts.filter((a) => !knownMsgIds.has(a.messageId));
    if (arrived.length > 0) {
      for (const a of arrived) knownMsgIds.add(a.messageId);
      knownPendingKeysRef.current = new Set(pendingArtifacts.map((p) => p.key));
      const emitted = arrived.filter((a) => a.emittedDirectly);
      const addedKeys = (emitted.length > 0 ? emitted : arrived.slice(0, 1)).map((a) => a.key);
      const primary = emitted.find((a) => a.isPrimary) ?? emitted[0] ?? arrived[0]!;

      commitState((prev) => {
        const merged = prev.openKeys.filter((k) => !k.startsWith('pending:') && validKeys.has(k));
        const mergedSet = new Set(merged);
        for (const k of addedKeys) {
          if (!mergedSet.has(k)) {
            mergedSet.add(k);
            merged.push(k);
          }
        }
        const markUnseen = !autoOpenCanvas || !canvasVisible;
        const unseen = markUnseen && !prev.unseenKeys.includes(primary.key)
          ? [...prev.unseenKeys, primary.key]
          : prev.unseenKeys;
        return { openKeys: merged, activeKey: primary.key, unseenKeys: unseen };
      });

      if (autoOpenCanvas) callbacksRef.current.onOpenCanvas();
      callbacksRef.current.onArtifactReadyAlert?.(primary);
      return;
    }

    const newPending = pendingArtifacts.filter((p) => !knownPendingKeysRef.current.has(p.key));
    knownPendingKeysRef.current = new Set(pendingArtifacts.map((p) => p.key));
    if (newPending.length > 0) {
      const latestPending = newPending[newPending.length - 1]!;
      commitState((prev) => {
        const merged = prev.openKeys.filter((k) => validKeys.has(k));
        const mergedSet = new Set(merged);
        for (const p of newPending) {
          if (!mergedSet.has(p.key)) {
            mergedSet.add(p.key);
            merged.push(p.key);
          }
        }
        return { openKeys: merged, activeKey: latestPending.key, unseenKeys: prev.unseenKeys };
      });
      if (autoOpenCanvas) callbacksRef.current.onOpenCanvas();
      return;
    }

    const hadPendingClearedToEmpty =
      stateRef.current.openKeys.some((k) => k.startsWith('pending:') && !validKeys.has(k)) &&
      stateRef.current.openKeys.filter((k) => validKeys.has(k)).length === 0;

    commitState((prev) => {
      const pruned = prev.openKeys.filter((k) => validKeys.has(k));
      const nextUnseen = prev.unseenKeys.filter((k) => validKeys.has(k));
      const nextActive = prev.activeKey && validKeys.has(prev.activeKey) ? prev.activeKey : (pruned[pruned.length - 1] ?? null);
      if (pruned.length === prev.openKeys.length && nextActive === prev.activeKey && nextUnseen.length === prev.unseenKeys.length) return prev;
      return { openKeys: pruned, activeKey: nextActive, unseenKeys: nextUnseen };
    });
    if (hadPendingClearedToEmpty) callbacksRef.current.onAllTabsClosed();
  }, [artifacts, autoOpenCanvas, canvasVisible, commitState, pendingArtifacts, threadId]);

  const byKey = useMemo(() => {
    const map = new Map<string, CanvasArtifactItem>(artifacts.map((a) => [a.key, a]));
    for (const p of pendingArtifacts) map.set(p.key, toPendingCanvasArtifactItem(p));
    return map;
  }, [artifacts, pendingArtifacts]);

  const openTabs = useMemo(
    () => state.openKeys.map((k) => byKey.get(k)).filter((a): a is CanvasArtifactItem => Boolean(a)),
    [byKey, state.openKeys],
  );
  const activeArtifact = (state.activeKey ? byKey.get(state.activeKey) : undefined) ?? openTabs[0] ?? null;

  const selectTab = useCallback((key: string) => {
    commitState((prev) => ({
      ...prev, activeKey: key, unseenKeys: prev.unseenKeys.filter((k) => k !== key),
    }));
  }, [commitState]);

  const openArtifact = useCallback((messageId: string | null, kind: CanvasArtifactKind) => {
    const exact = messageId ? artifacts.find((a) => a.messageId === messageId && a.kind === kind) : undefined;
    const byKind = [...artifacts].reverse().find((a) => a.kind === kind);
    const target = exact ?? byKind ?? [...artifacts].reverse().find((a) => a.isPrimary) ?? artifacts[artifacts.length - 1];
    if (!target) return;
    commitState((prev) => ({
      openKeys: prev.openKeys.includes(target.key) ? prev.openKeys : [...prev.openKeys, target.key],
      activeKey: target.key,
      unseenKeys: prev.unseenKeys.filter((k) => k !== target.key),
    }));
    callbacksRef.current.onOpenCanvas();
  }, [artifacts, commitState]);

  const closeTab = useCallback((key: string) => {
    const prev = stateRef.current;
    const idx = prev.openKeys.indexOf(key);
    if (idx === -1) return;
    const nextKeys = prev.openKeys.filter((k) => k !== key);
    const nextActive = prev.activeKey === key ? (nextKeys[idx - 1] ?? nextKeys[idx] ?? null) : prev.activeKey;
    const nextState: TabState = { openKeys: nextKeys, activeKey: nextActive, unseenKeys: prev.unseenKeys.filter((k) => k !== key) };
    stateRef.current = nextState;
    setState(nextState);
    if (nextKeys.length === 0) callbacksRef.current.onAllTabsClosed();
  }, []);

  const reopenFromHeader = useCallback(() => {
    commitState((prev) => {
      const nextKeys = prev.openKeys.length > 0 ? prev.openKeys : initialTabState(artifacts, pendingArtifacts).openKeys;
      return { openKeys: nextKeys, activeKey: prev.activeKey ?? nextKeys[0] ?? null, unseenKeys: [] };
    });
    callbacksRef.current.onOpenCanvas();
  }, [artifacts, commitState, pendingArtifacts]);

  const markAllSeen = useCallback(() => {
    commitState((prev) => (prev.unseenKeys.length === 0 ? prev : { ...prev, unseenKeys: [] }));
  }, [commitState]);

  return {
    openTabs, activeArtifact, unseenKeys: state.unseenKeys, readyAlertCount: state.unseenKeys.length,
    selectTab, openArtifact, closeTab, reopenFromHeader, markAllSeen,
  };
}
