'use client';

import {
  LandingLoopDefs,
  LandingLoopStageNodes,
  type LandingLoopSvgProps,
  type LoopStage,
} from './LandingLoopStages';

const PORTAL_FLOW_PATH =
  'M 130 180 ' +
  'C 270 110, 420 180, 560 180 ' +
  'L 640 180 ' +
  'C 780 180, 910 110, 1060 180 ' +
  'C 910 255, 780 180, 640 180 ' +
  'L 560 180 ' +
  'C 420 180, 270 250, 130 180 Z';

const PORTAL_STAGES: readonly LoopStage[] = [
  {
    id: 'expediente',
    labelTop: 'ENTRADA',
    labelBottom: 'DATOS CRUDOS',
    x: 130,
    y: 236,
    dotX: 130,
    dotY: 180,
    peak: 0.0,
    align: 'start',
  },
  {
    id: 'hitl',
    labelTop: 'FILTRO',
    labelBottom: 'PORTAL |–|',
    x: 600,
    y: 52,
    dotX: 600,
    dotY: 82,
    peak: 0.25,
    align: 'start',
  },
  {
    id: 'rgi',
    labelTop: 'ORDENA',
    labelBottom: 'CAPAS RGI 1–6',
    x: 840,
    y: 52,
    dotX: 840,
    dotY: 96,
    peak: 0.4,
    align: 'start',
  },
  {
    id: 'dictamen',
    labelTop: 'EMITE',
    labelBottom: 'PARTIDA NCM',
    x: 1060,
    y: 236,
    dotX: 1060,
    dotY: 180,
    peak: 0.55,
    align: 'end',
  },
];

const INPUT_WAVES = [
  'M 130 110 C 270 110, 410 164, 565 174',
  'M 130 146 C 270 146, 410 172, 565 178',
  'M 130 214 C 270 214, 410 188, 565 182',
  'M 130 250 C 270 250, 410 196, 565 186',
] as const;

const PRISM_LAYERS = [
  { x: 730, y: 112, h: 136, label: 'CAP' },
  { x: 805, y: 122, h: 116, label: 'PAR' },
  { x: 880, y: 132, h: 96, label: 'SUB' },
  { x: 955, y: 142, h: 76, label: '10D' },
] as const;

/** Striking Option B: Unstructured input streams passing through the Haforis |-| portal into aligned RGI layers. */
export function LandingPortalPrismSvg({
  pathRef,
  trailRef,
  glowRef,
  dotRef,
  activeStageIndex,
  onJumpToStage,
}: LandingLoopSvgProps) {
  return (
    <svg
      viewBox="0 0 1200 360"
      role="img"
      aria-label="Portal prisma de Haforis: datos sin ordenar transformados en capas RGI"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis-portal" />

      {INPUT_WAVES.map((d) => (
        <path
          key={d}
          d={d}
          fill="none"
          className="stroke-white/75 dark:stroke-white/[0.10]"
          strokeWidth="8"
          strokeLinecap="round"
          aria-hidden="true"
        />
      ))}

      <path
        ref={pathRef}
        d={PORTAL_FLOW_PATH}
        fill="none"
        className="stroke-white/90 dark:stroke-white/[0.12]"
        strokeWidth="12"
        strokeLinecap="round"
      />

      {PRISM_LAYERS.map((layer, idx) => {
        const isLit = activeStageIndex >= 2 && (activeStageIndex === 3 || idx < 3);
        return (
          <g key={layer.label} data-prism-layer={layer.label} aria-hidden="true">
            <rect
              x={layer.x}
              y={layer.y + 5}
              width="52"
              height={layer.h}
              rx="14"
              className="fill-black/[0.04] dark:fill-black/30"
            />
            <rect
              x={layer.x}
              y={layer.y}
              width="52"
              height={layer.h}
              rx="14"
              className={`transition-colors duration-300 ${
                isLit
                  ? 'fill-white dark:fill-white/[0.16] stroke-blue-600/50 dark:stroke-sky-400/50'
                  : 'fill-white/85 dark:fill-white/[0.10] stroke-black/[0.05] dark:stroke-white/[0.10]'
              }`}
              strokeWidth="1.25"
            />
            <text
              x={layer.x + 26}
              y="184"
              textAnchor="middle"
              className={`font-mono text-[10px] font-semibold ${
                isLit ? 'fill-blue-600 dark:fill-sky-300' : 'fill-ink-muted'
              }`}
            >
              {layer.label}
            </text>
          </g>
        );
      })}

      <g aria-hidden="true">
        <rect
          data-portal-pillar="left"
          x="568"
          y="80"
          width="22"
          height="200"
          rx="11"
          className="fill-white/95 dark:fill-white/[0.14] stroke-black/[0.06] dark:stroke-white/[0.12]"
          strokeWidth="1"
        />
        <rect
          x="595"
          y="168"
          width="10"
          height="24"
          rx="5"
          className="fill-blue-600 dark:fill-sky-400"
        />
        <rect
          data-portal-pillar="right"
          x="610"
          y="80"
          width="22"
          height="200"
          rx="11"
          className="fill-white/95 dark:fill-white/[0.14] stroke-black/[0.06] dark:stroke-white/[0.12]"
          strokeWidth="1"
        />
      </g>

      <path
        ref={trailRef}
        d={PORTAL_FLOW_PATH}
        fill="none"
        stroke="url(#haforis-portal-comet)"
        strokeWidth="4.5"
        strokeLinecap="round"
        filter="url(#haforis-portal-blur)"
      />

      <circle
        ref={glowRef}
        cx="130"
        cy="180"
        r="44"
        fill="url(#haforis-portal-dot-glow)"
        aria-hidden="true"
      />
      <circle ref={dotRef} cx="130" cy="180" r="5.5" className="fill-ink-primary" aria-hidden="true" />

      <LandingLoopStageNodes
        stages={PORTAL_STAGES}
        activeStageIndex={activeStageIndex}
        onJumpToStage={onJumpToStage}
      />
    </svg>
  );
}
