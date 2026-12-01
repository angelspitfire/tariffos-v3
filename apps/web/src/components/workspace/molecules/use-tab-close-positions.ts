'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { CanvasArtifactItem } from '@/lib/workspace/canvas-artifacts';

const CLOSE_BUTTON_INSET_PX = 22;

export function useTabClosePositions(openTabs: readonly CanvasArtifactItem[]) {
  const tablistRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const [closeLefts, setCloseLefts] = useState<Record<string, number>>({});

  const signature = openTabs.map((t) => `${t.key}:${t.pending ? 1 : 0}:${t.code}`).join('|');

  const measure = useCallback(() => {
    const next: Record<string, number> = {};
    for (const tab of openTabs) {
      const btn = tabRefs.current.get(tab.key);
      if (btn && btn.offsetWidth > 0) {
        next[tab.key] = btn.offsetLeft + btn.offsetWidth - CLOSE_BUTTON_INSET_PX;
      }
    }
    setCloseLefts((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (prevKeys.length === nextKeys.length && nextKeys.every((k) => prev[k] === next[k])) return prev;
      return next;
    });
  }, [openTabs]);

  useLayoutEffect(() => {
    measure();
    const listEl = tablistRef.current;
    if (!listEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(listEl);
    return () => observer.disconnect();
  }, [measure, signature]);

  return { tablistRef, tabRefs, closeLefts };
}
