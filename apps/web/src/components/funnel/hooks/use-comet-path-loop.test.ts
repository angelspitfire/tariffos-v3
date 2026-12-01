import { act, render } from '@testing-library/react';
import { createElement, useLayoutEffect, type RefObject } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoopStage } from '../molecules/LandingLoopStages';

const mockReducedMotion = vi.hoisted(() => ({
  value: false as boolean | null,
}));

vi.mock('framer-motion', () => ({
  useReducedMotion: () => mockReducedMotion.value,
}));

import { useCometPathLoop } from './use-comet-path-loop';

const TEST_STAGES: readonly LoopStage[] = [
  {
    id: 'start',
    labelTop: 'INGESTA',
    labelBottom: 'FACTURA',
    x: 100,
    y: 100,
    dotX: 100,
    dotY: 100,
    peak: 0,
    align: 'start',
  },
  {
    id: 'mid',
    labelTop: 'APLICA',
    labelBottom: 'RGI',
    x: 200,
    y: 100,
    dotX: 200,
    dotY: 100,
    peak: 0.5,
    align: 'start',
  },
];

const TOTAL_LENGTH = 1000;

function Harness({
  initialStage = 0,
  onApi,
}: {
  initialStage?: number;
  onApi: (api: ReturnType<typeof useCometPathLoop>) => void;
}) {
  const api = useCometPathLoop(TEST_STAGES, 0.1, initialStage);
  useLayoutEffect(() => {
    onApi(api);
  });
  return createElement(
    'div',
    { ref: api.containerRef },
    createElement(
      'svg',
      null,
      createElement('path', {
        ref: (el: SVGPathElement | null) => {
          if (el) {
            Object.assign(el, {
              getTotalLength: () => TOTAL_LENGTH,
              getPointAtLength: (len: number) => ({ x: len, y: 180 }),
            });
          }
          (api.pathRef as { current: SVGPathElement | null }).current = el;
        },
      }),
      createElement('path', { ref: api.trailRef }),
      createElement('circle', { ref: api.glowRef }),
      createElement('circle', { ref: api.dotRef as RefObject<SVGCircleElement | null> }),
    ),
  );
}

describe('useCometPathLoop', () => {
  let rafCallbacks: Map<number, FrameRequestCallback>;
  let nextRafId: number;
  let ioCallback: ((entries: IntersectionObserverEntry[]) => void) | null;
  let mediaListeners: Set<(e: MediaQueryListEvent) => void>;
  let nowMs: number;

  beforeEach(() => {
    mockReducedMotion.value = false;
    rafCallbacks = new Map();
    nextRafId = 1;
    ioCallback = null;
    mediaListeners = new Set();
    nowMs = 1000;

    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextRafId++;
        rafCallbacks.set(id, cb);
        return id;
      }),
    );
    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((id: number) => {
        rafCallbacks.delete(id);
      }),
    );
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: (entries: IntersectionObserverEntry[]) => void) {
          ioCallback = cb;
        }
        observe = vi.fn();
        disconnect = vi.fn();
        unobserve = vi.fn();
        takeRecords = vi.fn(() => []);
      },
    );
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: Boolean(mockReducedMotion.value),
        media: '(prefers-reduced-motion: reduce)',
        addEventListener: (_type: string, fn: (e: MediaQueryListEvent) => void) => {
          mediaListeners.add(fn);
        },
        removeEventListener: (_type: string, fn: (e: MediaQueryListEvent) => void) => {
          mediaListeners.delete(fn);
        },
      })),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not start autoplay when useReducedMotion returns null until it resolves to false', () => {
    mockReducedMotion.value = null;
    let api!: ReturnType<typeof useCometPathLoop>;
    const { rerender } = render(createElement(Harness, { onApi: (a) => (api = a) }));

    expect(api.isPaused).toBe(true);
    expect(rafCallbacks.size).toBe(0);

    mockReducedMotion.value = false;
    rerender(createElement(Harness, { onApi: (a) => (api = a) }));
    expect(api.isPaused).toBe(false);
    expect(rafCallbacks.size).toBe(1);
  });

  it('stops autoplay on live reduced-motion enable without clearing manual pause and allows explicit playback', () => {
    mockReducedMotion.value = false;
    let api!: ReturnType<typeof useCometPathLoop>;
    render(createElement(Harness, { onApi: (a) => (api = a) }));

    expect(api.isPaused).toBe(false);
    expect(rafCallbacks.size).toBe(1);

    // User manually pauses
    act(() => {
      api.setIsPaused(true);
    });
    expect(api.isPaused).toBe(true);
    expect(rafCallbacks.size).toBe(0);

    // OS reduced motion turns on, then off -> manual pause must stay preserved
    act(() => {
      for (const fn of mediaListeners) {
        fn({ matches: true } as MediaQueryListEvent);
      }
    });
    expect(api.isPaused).toBe(true);

    act(() => {
      for (const fn of mediaListeners) {
        fn({ matches: false } as MediaQueryListEvent);
      }
    });
    expect(api.isPaused).toBe(true);
    expect(rafCallbacks.size).toBe(0);

    // Explicit playback while reduced motion is active works
    act(() => {
      for (const fn of mediaListeners) {
        fn({ matches: true } as MediaQueryListEvent);
      }
    });
    expect(api.isPaused).toBe(true);
    act(() => {
      api.setIsPaused(false);
    });
    expect(api.isPaused).toBe(false);
    expect(rafCallbacks.size).toBe(1);
  });

  it('cancels pending rafId when hidden or paused and resets lastTime on resume', () => {
    mockReducedMotion.value = false;
    let api!: ReturnType<typeof useCometPathLoop>;
    render(createElement(Harness, { onApi: (a) => (api = a) }));

    expect(rafCallbacks.size).toBe(1);

    // Hide container via IntersectionObserver
    act(() => {
      ioCallback?.([{ isIntersecting: false } as IntersectionObserverEntry]);
    });
    expect(rafCallbacks.size).toBe(0);

    // Advance clock significantly while hidden, then become visible again
    nowMs += 5000;
    act(() => {
      ioCallback?.([{ isIntersecting: true } as IntersectionObserverEntry]);
    });
    expect(rafCallbacks.size).toBe(1);

    // Run first resumed frame 16ms later -> should advance by 16ms, NOT 5016ms
    nowMs += 16;
    const [firstId, cb] = Array.from(rafCallbacks.entries())[0]!;
    rafCallbacks.delete(firstId);
    act(() => {
      cb(nowMs);
    });

    const cx = Number(api.dotRef.current?.getAttribute('cx'));
    expect(cx).toBeLessThan(10);
  });

  it('keeps dash + gap equal to totalLen across autoplay and jumpToStage including peak 0', () => {
    mockReducedMotion.value = false;
    let api!: ReturnType<typeof useCometPathLoop>;
    render(createElement(Harness, { initialStage: 1, onApi: (a) => (api = a) }));

    const dashAuto = api.trailRef.current?.getAttribute('stroke-dasharray')?.split(' ').map(Number) ?? [];
    expect(dashAuto).toHaveLength(2);
    expect(dashAuto[0]! + dashAuto[1]!).toBeCloseTo(TOTAL_LENGTH, 4);

    act(() => {
      api.jumpToStage(0);
    });
    const dashJump = api.trailRef.current?.getAttribute('stroke-dasharray')?.split(' ').map(Number) ?? [];
    expect(dashJump).toHaveLength(2);
    expect(dashJump[0]! + dashJump[1]!).toBeCloseTo(TOTAL_LENGTH, 4);
    expect(Number(api.trailRef.current?.getAttribute('stroke-dashoffset'))).toBeCloseTo(160, 4);
  });

  it('hydrates without mismatch when SSR has null reduced-motion and client resolves to false', () => {
    function ToggleHarness() {
      const { isPaused } = useCometPathLoop(TEST_STAGES, 0.1, 0);
      return createElement('button', {
        type: 'button',
        'aria-label': isPaused ? 'Reanudar ciclo animado' : 'Pausar ciclo animado',
      });
    }

    mockReducedMotion.value = null;
    const serverHtml = renderToString(createElement(ToggleHarness));
    expect(serverHtml).toContain('Reanudar ciclo animado');

    const container = document.createElement('div');
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    const recoverableErrors: unknown[] = [];
    mockReducedMotion.value = false;
    let root: ReturnType<typeof hydrateRoot> | undefined;
    act(() => {
      root = hydrateRoot(container, createElement(ToggleHarness), {
        onRecoverableError: (err) => recoverableErrors.push(err),
      });
    });

    expect(recoverableErrors).toEqual([]);
    expect(container.querySelector('button')?.getAttribute('aria-label')).toBe('Pausar ciclo animado');

    act(() => {
      root?.unmount();
    });
    container.remove();
  });
});
