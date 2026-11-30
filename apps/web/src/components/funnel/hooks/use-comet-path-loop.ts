'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { LoopStage } from '../molecules/LandingLoopStages';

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

/** Shared 60fps SVG comet-path animation controller with IntersectionObserver & reduced-motion support. */
export function useCometPathLoop(stages: readonly LoopStage[], speed = 0.085, initialStage = 1) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const trailRef = useRef<SVGPathElement>(null);
  const glowRef = useRef<SVGCircleElement>(null);
  const dotRef = useRef<SVGCircleElement | SVGGElement>(null);

  const prefersReducedMotion = useReducedMotion();
  const [isPaused, setIsPaused] = useState<boolean>(() => Boolean(prefersReducedMotion));
  const [activeStageIndex, setActiveStageIndex] = useState<number>(initialStage);

  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;
  const progressRef = useRef(stages[initialStage]?.peak ?? 0.12);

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
    const trailLen = totalLen * 0.16;

    let isVisible = true;
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([entry]) => {
              if (entry) isVisible = entry.isIntersecting;
            },
            { threshold: 0.05 },
          )
        : null;
    io?.observe(container);

    const paintAt = (t: number) => {
      const len = (t % 1) * totalLen;
      const pt = pathEl.getPointAtLength(len);

      placeCometHead(dotRef.current, pt.x, pt.y);
      placeCometHead(glowRef.current, pt.x, pt.y);
      if (trailRef.current) {
        trailRef.current.setAttribute('stroke-dasharray', `${trailLen} ${totalLen}`);
        trailRef.current.setAttribute('stroke-dashoffset', `${-(len - trailLen)}`);
      }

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

    paintAt(progressRef.current);

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!isVisible || isPausedRef.current) return;
      progressRef.current = (progressRef.current + dt * speed) % 1;
      paintAt(progressRef.current);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      io?.disconnect();
    };
  }, [stages, speed]);

  const jumpToStage = (idx: number) => {
    setIsPaused(true);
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
    const trailLen = totalLen * 0.16;
    const len = stage.peak * totalLen;
    const pt = pathEl.getPointAtLength(len);
    placeCometHead(dotRef.current, pt.x, pt.y);
    placeCometHead(glowRef.current, pt.x, pt.y);
    if (trailRef.current) {
      trailRef.current.setAttribute('stroke-dasharray', `${trailLen} ${totalLen}`);
      trailRef.current.setAttribute('stroke-dashoffset', `${-(len - trailLen)}`);
    }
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
