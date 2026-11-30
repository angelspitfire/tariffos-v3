'use client';

import {
  LandingLoopDefs,
  LandingLoopStageNodes,
  type LandingLoopSvgProps,
  type LoopStage,
} from './LandingLoopStages';

const CONTAINER_TRACK_PATH =
  'M 210 180 ' +
  'C 210 85, 340 70, 600 70 ' +
  'C 860 70, 990 85, 990 180 ' +
  'C 990 275, 860 290, 600 290 ' +
  'C 340 290, 210 275, 210 180 Z';

const CONTAINER_STAGES: readonly LoopStage[] = [
  {
    id: 'expediente',
    labelTop: 'INGESTA',
    labelBottom: 'MANIFIESTO',
    x: 245,
    y: 174,
    dotX: 210,
    dotY: 180,
    peak: 0.0,
    align: 'start',
  },
  {
    id: 'hitl',
    labelTop: 'DETECTA',
    labelBottom: 'VACÍOS TÉCNICOS',
    x: 600,
    y: 44,
    dotX: 600,
    dotY: 70,
    peak: 0.25,
    align: 'start',
  },
  {
    id: 'rgi',
    labelTop: 'APLICA',
    labelBottom: 'MOTOR RGI 1–6',
    x: 955,
    y: 174,
    dotX: 990,
    dotY: 180,
    peak: 0.5,
    align: 'end',
  },
  {
    id: 'dictamen',
    labelTop: 'LIBERA',
    labelBottom: 'AFORO Y SÁBANA',
    x: 600,
    y: 325,
    dotX: 600,
    dotY: 290,
    peak: 0.75,
    align: 'start',
  },
];

const CONTAINERS = [
  { x: 320, y: 128, code: 'HAFU · 01', ribs: [16, 30, 44, 58, 72, 86, 100] },
  { x: 540, y: 128, code: 'RGI · 1–6', ribs: [16, 30, 44, 58, 72, 86, 100] },
  { x: 760, y: 128, code: 'NCM · VE', ribs: [16, 30, 44, 58, 72, 86, 100] },
] as const;

/** Option 3: Stylized corrugated containers along a continuous frosted comet track. */
export function LandingContainerFlowSvg({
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
      aria-label="Flujo de contenedores de Haforis: manifiesto, validación, RGI 1–6 y aforo"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis-containers" />

      <path
        d={CONTAINER_TRACK_PATH}
        fill="none"
        className="stroke-black/[0.04] dark:stroke-black/30"
        strokeWidth="40"
        strokeLinecap="round"
        transform="translate(0, 6)"
      />
      <path
        ref={pathRef}
        d={CONTAINER_TRACK_PATH}
        fill="none"
        className="stroke-white/95 dark:stroke-white/[0.14]"
        strokeWidth="32"
        strokeLinecap="round"
      />
      <path
        d={CONTAINER_TRACK_PATH}
        fill="none"
        className="stroke-black/[0.05] dark:stroke-white/[0.10]"
        strokeWidth="1"
      />

      {CONTAINERS.map((box, idx) => {
        const isActive =
          (idx === 0 && activeStageIndex === 0) ||
          (idx === 1 && (activeStageIndex === 1 || activeStageIndex === 2)) ||
          (idx === 2 && activeStageIndex === 3);
        return (
          <g
            key={box.code}
            data-container="haforis"
            transform={`translate(${box.x}, ${box.y})`}
            style={{
              transform: `translate(${box.x}px, ${isActive ? box.y - 6 : box.y}px)`,
              transition: 'transform 350ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <rect
              x="0"
              y="6"
              width="120"
              height="96"
              rx="14"
              className="fill-black/[0.05] dark:fill-black/35"
              aria-hidden="true"
            />
            <rect
              x="0"
              y="0"
              width="120"
              height="96"
              rx="14"
              className={`fill-white/95 dark:fill-white/[0.12] transition-colors duration-300 ${
                isActive
                  ? 'stroke-blue-600/70 dark:stroke-sky-400/70'
                  : 'stroke-black/[0.06] dark:stroke-white/[0.10]'
              }`}
              strokeWidth="1.25"
            />
            {box.ribs.map((rx) => (
              <rect
                key={rx}
                x={rx}
                y="18"
                width="6"
                height="46"
                rx="3"
                className={
                  isActive
                    ? 'fill-blue-600/35 dark:fill-sky-400/35 transition-colors duration-300'
                    : 'fill-ink-muted/20 transition-colors duration-300'
                }
              />
            ))}
            <rect
              x="16"
              y="74"
              width="28"
              height="6"
              rx="3"
              className={
                isActive
                  ? 'fill-blue-600 dark:fill-sky-400'
                  : 'fill-blue-600/45 dark:fill-sky-400/40'
              }
            />
            <text x="52" y="80" className="font-mono text-[9px] font-semibold fill-ink-secondary">
              {box.code}
            </text>
          </g>
        );
      })}

      <path
        ref={trailRef}
        d={CONTAINER_TRACK_PATH}
        fill="none"
        stroke="url(#haforis-containers-comet)"
        strokeWidth="4.5"
        strokeLinecap="round"
        filter="url(#haforis-containers-blur)"
      />

      <circle
        ref={glowRef}
        cx="210"
        cy="180"
        r="44"
        fill="url(#haforis-containers-dot-glow)"
        aria-hidden="true"
      />
      <circle ref={dotRef} cx="210" cy="180" r="5.5" className="fill-ink-primary" aria-hidden="true" />

      <LandingLoopStageNodes
        stages={CONTAINER_STAGES}
        activeStageIndex={activeStageIndex}
        onJumpToStage={onJumpToStage}
      />
    </svg>
  );
}
