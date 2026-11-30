'use client';

import {
  FrostedInfinityTrack,
  LandingLoopDefs,
  type LandingLoopSvgProps,
} from './LandingLoopStages';

const PILLARS = [
  { x: 104, coreX: 119, label: 'INGRESO', labelX: 122 },
  { x: 1060, coreX: 1075, label: 'EMISIÓN', labelX: 1078 },
] as const;

/** Stitch-inspired proposal: frosted pillars with electric-blue cores + INGRESO/EMISIÓN labels. */
export function LandingStitchLoopSvg(props: LandingLoopSvgProps) {
  return (
    <svg
      viewBox="0 0 1200 360"
      role="img"
      aria-label="Ciclo Stitch de Haforis: Ingesta de expediente, Validación pericial, Motor RGI y Dictamen PDF"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis-stitch" />
      <defs>
        <linearGradient id="haforis-stitch-pillar" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.25" />
          <stop offset="50%" stopColor="var(--accent-brand)" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.2" />
        </linearGradient>
      </defs>

      {PILLARS.map((pillar) => (
        <g key={pillar.label} data-stitch-pillar="haforis" aria-hidden="true">
          <rect
            x={pillar.x}
            y="74"
            width="36"
            height="216"
            rx="14"
            className="fill-black/[0.04] dark:fill-black/30"
            transform="translate(0, 5)"
          />
          <rect
            x={pillar.x}
            y="70"
            width="36"
            height="216"
            rx="14"
            className="fill-white/90 dark:fill-white/[0.11] stroke-black/[0.05] dark:stroke-white/[0.10]"
            strokeWidth="1"
          />
          <rect
            x={pillar.coreX}
            y="88"
            width="6"
            height="136"
            rx="3"
            fill="url(#haforis-stitch-pillar)"
          />
          <text
            x={pillar.labelX}
            y="250"
            textAnchor="middle"
            transform={`rotate(-90 ${pillar.labelX} 250)`}
            className="font-mono text-[9px] tracking-[0.12em] fill-ink-muted/80"
          >
            {pillar.label}
          </text>
        </g>
      ))}

      <FrostedInfinityTrack idPrefix="haforis-stitch" {...props} />
    </svg>
  );
}
