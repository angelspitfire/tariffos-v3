'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  createConvergingParticles,
  sampleNcmTargets,
  type ConvergingParticle,
} from '@/lib/funnel/hero-particle-targets';

const SPECTRUM_LIGHT = [
  'rgba(37, 99, 235, 0.65)',
  'rgba(14, 165, 233, 0.55)',
  'rgba(79, 70, 229, 0.5)',
  'rgba(15, 23, 42, 0.35)',
] as const;

const SPECTRUM_DARK = [
  'rgba(96, 165, 250, 0.78)',
  'rgba(56, 189, 248, 0.68)',
  'rgba(129, 140, 248, 0.62)',
  'rgba(226, 232, 240, 0.48)',
] as const;

const HERO_PANEL_HIDE_THRESHOLD = 0.354;
const HERO_CHIP_SHOW_THRESHOLD = 0.58;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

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
    let isMobile = false;
    let particles: ConvergingParticle[] = [];

    const rebuild = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      isMobile = width <= 960;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targets = isMobile ? [] : sampleNcmTargets(width, height);
      particles = createConvergingParticles(width, height, targets, isMobile);
    };

    const getScrollProgress = () => {
      if (isMobile || !heroRef?.current) return 0;
      const rect = heroRef.current.getBoundingClientRect();
      const span = heroRef.current.offsetHeight - window.innerHeight;
      return span > 0 ? clamp01(-rect.top / span) : 0;
    };

    let lastMorphStr = '';
    let lastHiddenStr = '';
    let lastChipStr = '';

    const drawFrame = (now: number) => {
      if (width === 0 || height === 0) return;
      const p = prefersReducedMotion ? 0 : getScrollProgress();
      const m = easeOutCubic(clamp01((p - 0.06) / 0.66));
      const host = morphTargetRef?.current;
      if (host) {
        const morphStr = m.toFixed(4);
        const hiddenStr = m > HERO_PANEL_HIDE_THRESHOLD ? 'true' : 'false';
        const chipStr = m > HERO_CHIP_SHOW_THRESHOLD ? 'true' : 'false';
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

      ctx.clearRect(0, 0, width, height);
      const isDark =
        Boolean(canvas.closest('.dark')) || document.documentElement.classList.contains('dark');
      const palette = isDark ? SPECTRUM_DARK : SPECTRUM_LIGHT;
      const inkSolid = isDark ? '#f8fafc' : '#0f172a';
      const brandSolid = isDark ? '#60a5fa' : '#1f4fe0';
      const cx = width * 0.5;
      const cy = height * 0.5;

      for (let i = 0; i < particles.length; i++) {
        const q = particles[i];
        if (!q) continue;
        const ang = q.angle + (prefersReducedMotion ? 0 : now * q.speed);
        const ox = cx + Math.cos(ang) * q.rx;
        const oy = cy + Math.sin(ang) * q.ry;

        if (q.target) {
          const k = easeOutCubic(clamp01((m - q.delay) / (1 - q.delay)));
          const baseAlpha = q.visibleAtRest ? (isDark ? 0.62 : 0.52) : 0;
          const alpha = baseAlpha + (0.98 - baseAlpha) * k;
          if (alpha <= 0.01) continue;

          const x = ox + (q.target.x - ox) * k;
          const y = oy + (q.target.y - oy) * k;
          const rot = (ang + Math.PI / 2) * (1 - k);
          const len = q.length * (1 - k) + 3.2 * k;
          const thick = 1.8 * (1 - k) + 3.2 * k;

          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = k > 0.72 ? (q.target.nat ? brandSolid : inkSolid) : (palette[q.colorIndex] ?? inkSolid);
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(-len / 2, -thick / 2, len, thick, 1.5);
          } else {
            ctx.rect(-len / 2, -thick / 2, len, thick);
          }
          ctx.fill();
          ctx.restore();
        } else {
          if (!q.visibleAtRest) continue;
          const alpha = (isDark ? 0.5 : 0.42) * (1 - m * 0.85);
          if (alpha <= 0.01) continue;
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(ang + Math.PI / 2);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = palette[q.colorIndex] ?? inkSolid;
          ctx.fillRect(-q.length / 2, -0.9, q.length, 1.8);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    };

    rebuild();
    drawFrame(performance.now());

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(rebuild) : null;
    if (observer && canvas.parentElement) observer.observe(canvas.parentElement);

    if (!prefersReducedMotion) {
      const tick = (now: number) => {
        drawFrame(now);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [heroRef, morphTargetRef, prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
    />
  );
}
