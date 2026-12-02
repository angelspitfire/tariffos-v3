'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { LoopStage } from '../molecules/landing-loop-data';

const TRAIL_RATIO = 0.16;
const MAX_FRAME_DELTA_SEC = 0.05;
const subscribeNoop = () => () => {};
const getClientHydrated = () => true;
const getServerHydrated = () => false;

function circularDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 1;
  return Math.min(diff, 1 - diff);
}

function placeCometHead(el: SVGElement | null, x: number, y: number) {
  if (!el) return;
  if (el.tagName.toLowerCase() === 'circle') {
    el.setAttribute('cx', x.toFixed(2));
    el.setAttribute('cy', y.toFixed(2));
    return;
  }
  el.setAttribute('transform', `translate(${x.toFixed(2)}, ${y.toFixed(2)})`);
}

function applyCometPose(
  pathEl: SVGPathElement,
  dotEl: SVGElement | null,
  glowEl: SVGElement | null,
  trailEl: SVGPathElement | null,
  progress: number,
  totalLen: number,
) {
  const wrapped = ((progress % 1) + 1) % 1;
  const len = wrapped * totalLen;
  const trailLen = totalLen * TRAIL_RATIO;
  const gapLen = totalLen - trailLen;
  const pt = pathEl.getPointAtLength(len);

  placeCometHead(dotEl, pt.x, pt.y);
  placeCometHead(glowEl, pt.x, pt.y);
  if (trailEl) {
    trailEl.setAttribute('stroke-dasharray', `${trailLen} ${gapLen}`);
    trailEl.setAttribute('stroke-dashoffset', `${-(len - trailLen)}`);
  }
}

/** Shared 60fps SVG comet-path animation controller with IntersectionObserver & reduced-motion support. */
export function useCometPathLoop(stages: readonly LoopStage[], speed = 0.085, initialStage = 1) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const trailRef = useRef<SVGPathElement>(null);
  const glowRef = useRef<SVGCircleElement>(null);
  const dotRef = useRef<SVGCircleElement | SVGGElement>(null);

  const hydrated = useSyncExternalStore(subscribeNoop, getClientHydrated, getServerHydrated);
  const motionReduced = useReducedMotion();
  const [mediaReduced, setMediaReduced] = useState<boolean | null>(null);
  const reducedMotion: boolean | null = hydrated ? (mediaReduced ?? motionReduced) : null;

  const [manualPaused, setManualPaused] = useState<boolean>(false);
  const [allowReducedMotionPlayback, setAllowReducedMotionPlayback] = useState<boolean>(false);
  const [activeStageIndex, setActiveStageIndex] = useState<number>(initialStage);

  const isPaused = manualPaused || (reducedMotion !== false && !allowReducedMotionPlayback);

  const isPausedRef = useRef(isPaused);
  const reducedMotionRef = useRef(reducedMotion);
  useEffect(() => {
    isPausedRef.current = isPaused;
    reducedMotionRef.current = reducedMotion;
  }, [isPaused, reducedMotion]);
  const progressRef = useRef(stages[initialStage]?.peak ?? 0.12);
  const loopControlRef = useRef<{ start: () => void; stop: () => void } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => {
      setMediaReduced(event.matches);
    };
    mql.addEventListener('change', onChange);
    return () => {
      mql.removeEventListener('change', onChange);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion === true) {
      setAllowReducedMotionPlayback(false);
    }
  }, [reducedMotion]);

  useEffect(() => {
    const container = containerRef.current;
    const pathEl = pathRef.current;
    if (
      !container ||
      !pathEl ||
      typeof pathEl.getTotalLength !== 'function' ||
      typeof pathEl.getPointAtLength !== 'function'
    ) {
      return;
    }

    const totalLen = pathEl.getTotalLength();
    if (!Number.isFinite(totalLen) || totalLen <= 0) return;

    let isVisible = true;
    let rafId = 0;
    let lastTime = performance.now();

    const paintAt = (t: number) => {
      applyCometPose(pathEl, dotRef.current, glowRef.current, trailRef.current, t, totalLen);

      let bestIdx = 0;
      let bestDist = 1;
      for (let i = 0; i < stages.length; i++) {
        const stage = stages[i];
        if (!stage) continue;
        const d = circularDistance(t, stage.peak);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      setActiveStageIndex((prev) => (prev === bestIdx ? prev : bestIdx));
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (!isVisible || isPausedRef.current) return;
      const dt = Math.min(Math.max(0, (now - lastTime) / 1000), MAX_FRAME_DELTA_SEC);
      lastTime = now;

      progressRef.current = (progressRef.current + dt * speed) % 1;
      paintAt(progressRef.current);

      if (isVisible && !isPausedRef.current) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (!isVisible || isPausedRef.current || rafId !== 0) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    loopControlRef.current = { start: startLoop, stop: stopLoop };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([entry]) => {
              if (!entry) return;
              isVisible = entry.isIntersecting;
              if (isVisible) {
                startLoop();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.05 },
          )
        : null;
    io?.observe(container);

    paintAt(progressRef.current);
    startLoop();

    return () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      stopLoop();
      loopControlRef.current = null;
      io?.disconnect();
    };
  }, [stages, speed]);

  useEffect(() => {
    if (isPaused) {
      loopControlRef.current?.stop();
    } else {
      loopControlRef.current?.start();
    }
  }, [isPaused]);

  const setIsPaused: Dispatch<SetStateAction<boolean>> = (value) => {
    const next = typeof value === 'function' ? value(isPausedRef.current) : value;
    if (next) {
      setManualPaused(true);
      setAllowReducedMotionPlayback(false);
    } else {
      setManualPaused(false);
      if (reducedMotionRef.current !== false) {
        setAllowReducedMotionPlayback(true);
      }
    }
  };

  const jumpToStage = (idx: number) => {
    setManualPaused(true);
    setAllowReducedMotionPlayback(false);
    setActiveStageIndex(idx);
    const stage = stages[idx];
    if (!stage) return;
    progressRef.current = stage.peak;
    const pathEl = pathRef.current;
    if (
      !pathEl ||
      typeof pathEl.getTotalLength !== 'function' ||
      typeof pathEl.getPointAtLength !== 'function'
    ) {
      return;
    }
    const totalLen = pathEl.getTotalLength();
    if (!Number.isFinite(totalLen) || totalLen <= 0) return;
    applyCometPose(pathEl, dotRef.current, glowRef.current, trailRef.current, stage.peak, totalLen);
  };

  return {
    containerRef,
    pathRef,
    trailRef,
    glowRef,
    dotRef,
    isPaused,
    setIsPaused,
    activeStageIndex,
    jumpToStage,
  };
}
