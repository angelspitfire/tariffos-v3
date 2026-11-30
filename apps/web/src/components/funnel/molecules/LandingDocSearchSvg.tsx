'use client';

import {
  LandingLoopDefs,
  LandingLoopStageNodes,
  type LandingLoopSvgProps,
  type LoopStage,
} from './LandingLoopStages';

const SEARCH_PATH =
  'M 210 185 ' +
  'C 320 95, 450 95, 560 175 ' +
  'C 670 255, 810 255, 990 175 ' +
  'C 830 85, 670 85, 560 175 ' +
  'C 450 265, 320 265, 210 185 Z';

const SEARCH_STAGES: readonly LoopStage[] = [
  {
    id: 'expediente',
    labelTop: 'INGESTA',
    labelBottom: 'FACTURA PDF',
    x: 205,
    y: 288,
    dotX: 250,
    dotY: 258,
    peak: 0.0,
    align: 'start',
  },
  {
    id: 'hitl',
    labelTop: 'DETECTA',
    labelBottom: 'VACÍOS TÉCNICOS',
    x: 495,
    y: 288,
    dotX: 495,
    dotY: 258,
    peak: 0.2,
    align: 'start',
  },
  {
    id: 'rgi',
    labelTop: 'APLICA',
    labelBottom: 'ARANCEL NCM',
    x: 725,
    y: 288,
    dotX: 725,
    dotY: 258,
    peak: 0.45,
    align: 'start',
  },
  {
    id: 'dictamen',
    labelTop: 'EMITE',
    labelBottom: 'PARTIDA VERIFICADA',
    x: 995,
    y: 288,
    dotX: 950,
    dotY: 258,
    peak: 0.72,
    align: 'end',
  },
];

const DOC_CARDS = [
  { x: 165, y: 72, tag: 'DOC · 01', code: 'FACTURA' },
  { x: 490, y: 72, tag: 'RGI 1–6', code: 'NOTA LEGAL' },
  { x: 815, y: 72, tag: 'NCM · VE', code: '8471.30.00' },
] as const;

const LENS_POSITIONS = [
  { x: 270, y: 152 },
  { x: 595, y: 152 },
  { x: 760, y: 168 },
  { x: 920, y: 152 },
] as const;

/** Option 2: Frosted legal/tariff documents with an animated magnifying glass & comet scan. */
export function LandingDocSearchSvg({
  pathRef,
  trailRef,
  glowRef,
  dotRef,
  activeStageIndex,
  onJumpToStage,
}: LandingLoopSvgProps) {
  const lens = LENS_POSITIONS[activeStageIndex] ?? LENS_POSITIONS[0];

  return (
    <svg
      viewBox="0 0 1200 360"
      role="img"
      aria-label="Búsqueda documental de Haforis: lectura de factura, notas legales y arancel NCM"
      className="relative z-10 w-full h-auto overflow-visible"
    >
      <LandingLoopDefs idPrefix="haforis-search" />

      {DOC_CARDS.map((doc, idx) => {
        const isHit =
          (idx === 0 && activeStageIndex === 0) ||
          (idx === 1 && (activeStageIndex === 1 || activeStageIndex === 2)) ||
          (idx === 2 && activeStageIndex === 3);
        return (
          <g key={doc.tag} transform={`translate(${doc.x}, ${doc.y})`}>
            <rect
              x="0"
              y="6"
              width="220"
              height="168"
              rx="18"
              className="fill-black/[0.04] dark:fill-black/30"
              aria-hidden="true"
            />
            <rect
              x="0"
              y="0"
              width="220"
              height="168"
              rx="18"
              className={`fill-white/95 dark:fill-white/[0.10] transition-colors duration-300 ${
                isHit
                  ? 'stroke-blue-600/60 dark:stroke-sky-400/60'
                  : 'stroke-black/[0.05] dark:stroke-white/[0.10]'
              }`}
              strokeWidth="1.25"
            />
            <rect x="20" y="22" width="76" height="8" rx="4" className="fill-ink-primary/20" />
            <rect x="20" y="46" width="166" height="7" rx="3.5" className="fill-ink-muted/20" />
            <rect x="20" y="64" width="140" height="7" rx="3.5" className="fill-ink-muted/20" />
            <rect
              x="20"
              y="88"
              width="180"
              height="26"
              rx="8"
              className={
                isHit
                  ? 'fill-blue-600/15 dark:fill-sky-400/20 transition-colors duration-300'
                  : 'fill-ink-muted/10 transition-colors duration-300'
              }
            />
            <text
              x="32"
              y="105"
              className={`font-mono text-[11px] font-semibold ${
                isHit ? 'fill-blue-600 dark:fill-sky-300' : 'fill-ink-secondary'
              }`}
            >
              {doc.code}
            </text>
            <rect x="20" y="130" width="118" height="7" rx="3.5" className="fill-ink-muted/20" />
            <text x="20" y="152" className="font-mono text-[10px] fill-ink-muted">
              {doc.tag}
            </text>
          </g>
        );
      })}

      <path
        ref={pathRef}
        d={SEARCH_PATH}
        fill="none"
        className="stroke-white/80 dark:stroke-white/[0.10]"
        strokeWidth="18"
        strokeLinecap="round"
      />
      <path
        ref={trailRef}
        d={SEARCH_PATH}
        fill="none"
        stroke="url(#haforis-search-comet)"
        strokeWidth="4.5"
        strokeLinecap="round"
        filter="url(#haforis-search-blur)"
      />

      <circle ref={glowRef} cx="210" cy="185" r="44" fill="url(#haforis-search-dot-glow)" aria-hidden="true" />
      <circle ref={dotRef} cx="210" cy="185" r="5" className="fill-ink-primary" aria-hidden="true" />

      <g
        data-lens="haforis-search"
        style={{
          transform: `translate(${lens.x}px, ${lens.y}px)`,
          transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        aria-hidden="true"
      >
        <circle cx="0" cy="0" r="34" className="fill-blue-600/12 dark:fill-sky-400/15" />
        <circle
          cx="0"
          cy="0"
          r="28"
          className="fill-white/40 dark:fill-slate-900/40 stroke-blue-600 dark:stroke-sky-400"
          strokeWidth="4"
        />
        <line
          x1="20"
          y1="20"
          x2="40"
          y2="40"
          className="stroke-ink-primary"
          strokeWidth="6"
          strokeLinecap="round"
        />
      </g>

      <LandingLoopStageNodes
        stages={SEARCH_STAGES}
        activeStageIndex={activeStageIndex}
        onJumpToStage={onJumpToStage}
      />
    </svg>
  );
}
