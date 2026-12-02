'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CanvasArtifactItem } from '@/lib/workspace/canvas-artifacts';

const CLOSE_BUTTON_INSET_PX = 22;
const SUBPIXEL_TOLERANCE_PX = 1;

export function useTabClosePositions(openTabs: readonly CanvasArtifactItem[]) {
  const tablistRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const openTabsRef = useRef(openTabs);
  useEffect(() => {
    openTabsRef.current = openTabs;
  }, [openTabs]);
  const [closeLefts, setCloseLefts] = useState<Record<string, number>>({});

  const signature = openTabs.map((t) => `${t.key}:${t.pending ? 1 : 0}:${t.code}`).join('|');

  const measure = useCallback(() => {
    const next: Record<string, number> = {};
    for (const tab of openTabsRef.current) {
      const btn = tabRefs.current.get(tab.key);
      if (btn && btn.offsetWidth > 0) {
        next[tab.key] = btn.offsetLeft + btn.offsetWidth - CLOSE_BUTTON_INSET_PX;
      }
    }
    setCloseLefts((prev) => {
      const prevKeys = Object.keys(prev);
      const nextKeys = Object.keys(next);
      if (
        prevKeys.length === nextKeys.length &&
        nextKeys.every((k) => prev[k] !== undefined && Math.abs(prev[k]! - next[k]!) <= SUBPIXEL_TOLERANCE_PX)
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  useLayoutEffect(() => {
    measure();
    const listEl = tablistRef.current;
    if (!listEl || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const observer = new ResizeObserver(() => {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(measure);
      } else {
        measure();
      }
    });
    observer.observe(listEl);
    return () => {
      if (rafId && typeof window !== 'undefined') window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [measure, signature]);

  return { tablistRef, tabRefs, closeLefts };
}
