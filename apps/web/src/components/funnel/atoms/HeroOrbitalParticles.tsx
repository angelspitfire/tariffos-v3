'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  clamp01,
  easeOutCubic,
  renderOrbitalParticlesFrame,
} from '@/lib/funnel/hero-particle-renderer';
import {
  createConvergingParticles,
  sampleNcmTargets,
  type ConvergingParticle,
} from '@/lib/funnel/hero-particle-targets';

const HERO_PANEL_HIDE_THRESHOLD = 0.354;
const HERO_CHIP_SHOW_THRESHOLD = 0.58;

export interface HeroOrbitalParticlesProps {
  heroRef?: RefObject<HTMLElement | null>;
  morphTargetRef?: RefObject<HTMLElement | null>;
}

export function HeroOrbitalParticles({ heroRef, morphTargetRef }: HeroOrbitalParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let heroTop = 0;
    let heroSpan = 0;
    let isMobile = false;
    let isVisible = true;
    let particles: ConvergingParticle[] = [];

    const rebuild = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      isMobile = width <= 960;
      if (!isMobile && heroRef?.current) {
        heroTop = heroRef.current.getBoundingClientRect().top + window.scrollY;
        heroSpan = Math.max(0, heroRef.current.offsetHeight - window.innerHeight);
      } else {
        heroTop = 0;
        heroSpan = 0;
      }
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targets = isMobile ? [] : sampleNcmTargets(width, height);
      particles = createConvergingParticles(width, height, targets, isMobile);
    };

    const getScrollProgress = () => {
      if (isMobile || heroSpan <= 0) return 0;
      return clamp01((window.scrollY - heroTop) / heroSpan);
    };

    let lastMorphStr = '';
    let lastHiddenStr = '';
    let lastChipStr = '';

    const drawFrame = (now: number) => {
      if (width === 0 || height === 0) return;
      const p = prefersReducedMotion ? 0 : getScrollProgress();
      const morph = easeOutCubic(clamp01((p - 0.06) / 0.66));
      const host = morphTargetRef?.current;
      if (host) {
        const morphStr = morph.toFixed(4);
        const hiddenStr = morph > HERO_PANEL_HIDE_THRESHOLD ? 'true' : 'false';
        const chipStr = morph > HERO_CHIP_SHOW_THRESHOLD ? 'true' : 'false';
        if (morphStr !== lastMorphStr) {
          host.style.setProperty('--hero-morph', morphStr);
          lastMorphStr = morphStr;
        }
        if (hiddenStr !== lastHiddenStr) {
          host.dataset.heroHidden = hiddenStr;
          lastHiddenStr = hiddenStr;
        }
        if (chipStr !== lastChipStr) {
          host.dataset.heroChip = chipStr;
          lastChipStr = chipStr;
        }
      }

      renderOrbitalParticlesFrame({
        ctx,
        canvas,
        width,
        height,
        now,
        morph,
        particles,
        prefersReducedMotion,
      });
    };

    rebuild();
    drawFrame(performance.now());

    const tick = (now: number) => {
      if (!isVisible) {
        rafId = 0;
        return;
      }
      drawFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (prefersReducedMotion || rafId || !isVisible) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(rebuild) : null;
    if (observer && canvas.parentElement) observer.observe(canvas.parentElement);

    const themeObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            drawFrame(performance.now());
          })
        : null;
    themeObserver?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const visibilityTarget = heroRef?.current ?? canvas;
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            ([entry]) => {
              if (!entry) return;
              isVisible = entry.isIntersecting;
              if (isVisible) startLoop();
              else if (rafId) {
                window.cancelAnimationFrame(rafId);
                rafId = 0;
              }
            },
            { threshold: 0.01 },
          )
        : null;
    io?.observe(visibilityTarget);

    startLoop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      themeObserver?.disconnect();
      io?.disconnect();
    };
  }, [heroRef, morphTargetRef, prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
