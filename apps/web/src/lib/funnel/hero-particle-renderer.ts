import type { ConvergingParticle } from './hero-particle-targets';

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

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export interface OrbitalParticleFrameParams {
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  now: number;
  morph: number;
  particles: ConvergingParticle[];
  prefersReducedMotion: boolean | null;
}

export function renderOrbitalParticlesFrame({
  ctx,
  canvas,
  width,
  height,
  now,
  morph,
  particles,
  prefersReducedMotion,
}: OrbitalParticleFrameParams): void {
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
      const k = easeOutCubic(clamp01((morph - q.delay) / (1 - q.delay)));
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
      const alpha = (isDark ? 0.5 : 0.42) * (1 - morph * 0.85);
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
}
