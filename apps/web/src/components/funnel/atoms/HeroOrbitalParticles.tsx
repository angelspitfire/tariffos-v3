'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

interface DashParticle {
  angle: number;
  radiusX: number;
  radiusY: number;
  speed: number;
  length: number;
  width: number;
  opacity: number;
  colorIndex: number;
  phase: number;
  tilt: number;
}

interface DustSpec {
  x: number;
  y: number;
  r: number;
  alpha: number;
  colorIndex: number;
}

const SPECTRUM_LIGHT = [
  'rgba(37, 99, 235, 0.42)',
  'rgba(14, 165, 233, 0.34)',
  'rgba(79, 70, 229, 0.3)',
  'rgba(16, 185, 129, 0.24)',
] as const;

const SPECTRUM_DARK = [
  'rgba(96, 165, 250, 0.46)',
  'rgba(56, 189, 248, 0.38)',
  'rgba(129, 140, 248, 0.34)',
  'rgba(52, 211, 153, 0.28)',
] as const;

function createParticles(count: number): DashParticle[] {
  return Array.from({ length: count }, (_, idx) => {
    const band = (idx % 6) / 6;
    const depth = (idx % 3) / 2;
    return {
      angle: (idx / count) * Math.PI * 2 + (idx % 4) * 0.09,
      radiusX: 0.33 + band * 0.19 + ((idx * 19) % 11) * 0.008,
      radiusY: 0.26 + band * 0.16 + ((idx * 13) % 11) * 0.007,
      speed: (0.026 + depth * 0.018) * (idx % 7 === 0 ? -0.5 : 1),
      length: 6 + depth * 7 + (idx % 3) * 2,
      width: 1.0 + depth * 0.65,
      opacity: 0.32 + depth * 0.34,
      colorIndex: idx % SPECTRUM_LIGHT.length,
      phase: idx * 0.47,
      tilt: ((idx % 5) - 2) * 0.06,
    };
  });
}

function createDust(count: number): DustSpec[] {
  return Array.from({ length: count }, (_, idx) => ({
    x: ((idx * 37) % 100) / 100,
    y: ((idx * 61 + 17) % 100) / 100,
    r: 0.9 + (idx % 3) * 0.45,
    alpha: 0.1 + (idx % 3) * 0.04,
    colorIndex: idx % SPECTRUM_LIGHT.length,
  }));
}

export function HeroOrbitalParticles() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles = createParticles(96);
    const dust = createDust(36);
    let rafId = 0;
    let width = 0;
    let height = 0;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let mouseX = 0;
    let mouseY = 0;
    const startTime = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handleMouseMove = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetMouseX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      targetMouseY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };

    const drawFrame = (elapsedSec: number) => {
      if (width === 0 || height === 0) return;
      ctx.clearRect(0, 0, width, height);
      mouseX += (targetMouseX - mouseX) * 0.035;
      mouseY += (targetMouseY - mouseY) * 0.035;

      const isDark = document.documentElement.classList.contains('dark');
      const palette = isDark ? SPECTRUM_DARK : SPECTRUM_LIGHT;
      const scrollRatio = Math.min(1, window.scrollY / 700);
      const cx = width * 0.5 + mouseX * 14;
      const cy = Math.min(height * 0.24, 240) + mouseY * 10 - scrollRatio * 36;
      const baseRx = Math.min(width * 0.44, 620) * (1 + scrollRatio * 0.1);
      const baseRy = Math.min(height * 0.21, 210) * (1 + scrollRatio * 0.1);

      for (let d = 0; d < dust.length; d++) {
        const sp = dust[d];
        ctx.fillStyle = palette[sp.colorIndex];
        ctx.globalAlpha = sp.alpha;
        ctx.beginPath();
        ctx.arc(sp.x * width, sp.y * Math.min(height, 560), sp.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.lineCap = 'round';
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const a = p.angle + elapsedSec * p.speed;
        const breathe = 1 + Math.sin(elapsedSec * 0.5 + p.phase) * 0.03;
        const rx = baseRx * (0.72 + p.radiusX * 0.72) * breathe;
        const ry = baseRy * (0.72 + p.radiusY * 0.85) * breathe;
        const x = cx + Math.cos(a) * rx;
        const y = cy + Math.sin(a) * ry;
        const distFromCenter = Math.hypot((x - cx) / (baseRx * 0.52), (y - cy) / (baseRy * 0.62));
        const centerFade = Math.min(1, Math.max(0.08, (distFromCenter - 0.65) * 1.25));
        const tangentAngle = Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx) + p.tilt;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tangentAngle);
        ctx.strokeStyle = palette[p.colorIndex];
        ctx.globalAlpha = p.opacity * centerFade;
        ctx.lineWidth = p.width;
        ctx.beginPath();
        ctx.moveTo(-p.length * 0.5, 0);
        ctx.lineTo(p.length * 0.5, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    resize();
    drawFrame(0);

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (observer && canvas.parentElement) observer.observe(canvas.parentElement);

    if (!prefersReducedMotion) {
      window.addEventListener('mousemove', handleMouseMove, { passive: true });
      const tick = (now: number) => {
        drawFrame((now - startTime) * 0.001);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', handleMouseMove);
      observer?.disconnect();
    };
  }, [prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
