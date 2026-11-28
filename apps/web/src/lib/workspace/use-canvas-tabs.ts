'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  resolveDefaultOpenKeys,
  type CanvasArtifactItem,
  type CanvasArtifactKind,
} from './canvas-artifacts';

interface UseCanvasTabsParams {
  threadId: string | null;
  artifacts: readonly CanvasArtifactItem[];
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

function initialTabState(artifacts: readonly CanvasArtifactItem[]): TabState {
  const openKeys = resolveDefaultOpenKeys(artifacts);
  return { openKeys, activeKey: openKeys[0] ?? null, unseenKeys: [] };
}

/**
 * Manages closeable Canvas tabs per thread and emits ready alerts whenever a
 * new artifact finishes generating, whether autoOpenCanvas is enabled or not.
 */
export function useCanvasTabs({
  threadId, artifacts, canvasVisible, autoOpenCanvas,
  onOpenCanvas, onAllTabsClosed, onArtifactReadyAlert,
}: UseCanvasTabsParams) {
  const [state, setState] = useState<TabState>(() => initialTabState(artifacts));
  const stateRef = useRef(state);
  stateRef.current = state;
  const syncedThreadRef = useRef<string | null>(threadId);
  const knownMsgIdsRef = useRef<Set<string>>(new Set(artifacts.map((a) => a.messageId)));
  const callbacksRef = useRef({ onOpenCanvas, onAllTabsClosed, onArtifactReadyAlert });
  callbacksRef.current = { onOpenCanvas, onAllTabsClosed, onArtifactReadyAlert };

  const commitState = useCallback((next: TabState | ((prev: TabState) => TabState)) => {
    setState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      stateRef.current = resolved;
      return resolved;
    });
  }, []);

  useEffect(() => {
    const validKeys = new Set(artifacts.map((a) => a.key));
    if (threadId !== syncedThreadRef.current) {
      syncedThreadRef.current = threadId;
      knownMsgIdsRef.current = new Set(artifacts.map((a) => a.messageId));
      commitState(initialTabState(artifacts));
      return;
    }

    const arrived = artifacts.filter((a) => !knownMsgIdsRef.current.has(a.messageId));
    if (arrived.length > 0) {
      for (const a of arrived) knownMsgIdsRef.current.add(a.messageId);
      const emitted = arrived.filter((a) => a.emittedDirectly);
      const addedKeys = (emitted.length > 0 ? emitted : arrived.slice(0, 1)).map((a) => a.key);
      const primary = emitted.find((a) => a.isPrimary) ?? emitted[0] ?? arrived[0]!;

      commitState((prev) => {
        const merged = [...prev.openKeys.filter((k) => validKeys.has(k))];
        for (const k of addedKeys) if (!merged.includes(k)) merged.push(k);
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

    commitState((prev) => {
      const pruned = prev.openKeys.filter((k) => validKeys.has(k));
      const nextUnseen = prev.unseenKeys.filter((k) => validKeys.has(k));
      const nextActive = prev.activeKey && validKeys.has(prev.activeKey) ? prev.activeKey : (pruned[pruned.length - 1] ?? null);
      if (pruned.length === prev.openKeys.length && nextActive === prev.activeKey && nextUnseen.length === prev.unseenKeys.length) return prev;
      return { openKeys: pruned, activeKey: nextActive, unseenKeys: nextUnseen };
    });
  }, [artifacts, autoOpenCanvas, canvasVisible, commitState, threadId]);

  const byKey = useMemo(() => new Map(artifacts.map((a) => [a.key, a])), [artifacts]);
  const openTabs = useMemo(
    () => state.openKeys.map((k) => byKey.get(k)).filter((a): a is CanvasArtifactItem => Boolean(a)),
    [byKey, state.openKeys],
  );
  const activeArtifact = (state.activeKey ? byKey.get(state.activeKey) : undefined) ?? openTabs[0] ?? null;

  const selectTab = useCallback((key: string) => {
    commitState((prev) => ({
      ...prev,
      activeKey: key,
      unseenKeys: prev.unseenKeys.filter((k) => k !== key),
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
      const nextKeys = prev.openKeys.length > 0 ? prev.openKeys : resolveDefaultOpenKeys(artifacts);
      return { openKeys: nextKeys, activeKey: prev.activeKey ?? nextKeys[0] ?? null, unseenKeys: [] };
    });
    callbacksRef.current.onOpenCanvas();
  }, [artifacts, commitState]);

  const markAllSeen = useCallback(() => {
    commitState((prev) => (prev.unseenKeys.length === 0 ? prev : { ...prev, unseenKeys: [] }));
  }, [commitState]);

  return {
    openTabs, activeArtifact, unseenKeys: state.unseenKeys, readyAlertCount: state.unseenKeys.length,
    selectTab, openArtifact, closeTab, reopenFromHeader, markAllSeen,
  };
}
