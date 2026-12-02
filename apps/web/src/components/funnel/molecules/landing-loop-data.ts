import type { RefObject } from 'react';

export interface LoopStage {
  readonly id: string;
  readonly labelTop: string;
  readonly labelBottom: string;
  readonly x: number;
  readonly y: number;
  readonly dotX: number;
  readonly dotY: number;
  readonly peak: number;
  readonly align: 'start' | 'end';
}

export interface LandingLoopSvgProps {
  pathRef: RefObject<SVGPathElement | null>;
  trailRef: RefObject<SVGPathElement | null>;
  glowRef: RefObject<SVGCircleElement | null>;
  dotRef: RefObject<SVGCircleElement | SVGGElement | null>;
  activeStageIndex: number;
  onJumpToStage: (idx: number) => void;
}

export const FIGURE_EIGHT_PATH =
  'M 600 180 ' +
  'C 645 92, 710 55, 765 55 ' +
  'C 835 55, 890 110, 890 180 ' +
  'C 890 250, 835 305, 765 305 ' +
  'C 710 305, 645 268, 600 180 ' +
  'C 555 92, 490 55, 435 55 ' +
  'C 365 55, 310 110, 310 180 ' +
  'C 310 250, 365 305, 435 305 ' +
  'C 490 305, 555 268, 600 180 Z';

export const LOOP_STAGES: readonly LoopStage[] = [
  {
    id: 'expediente',
    labelTop: 'INGESTA',
    labelBottom: 'EXPEDIENTE',
    x: 342,
    y: 174,
    dotX: 310,
    dotY: 180,
    peak: 0.75,
    align: 'start',
  },
  {
    id: 'hitl',
    labelTop: 'DETECTA',
    labelBottom: 'VACÍOS TÉCNICOS',
    x: 560,
    y: 174,
    dotX: 590,
    dotY: 180,
    peak: 0.0,
    align: 'end',
  },
  {
    id: 'rgi',
    labelTop: 'APLICA',
    labelBottom: 'MOTOR RGI 1–6',
    x: 640,
    y: 174,
    dotX: 755,
    dotY: 55,
    peak: 0.125,
    align: 'start',
  },
  {
    id: 'dictamen',
    labelTop: 'EMITE',
    labelBottom: 'DICTAMEN Y SÁBANA',
    x: 858,
    y: 174,
    dotX: 890,
    dotY: 180,
    peak: 0.25,
    align: 'end',
  },
] as const;

export const NEURAL_STAGES: readonly LoopStage[] = [
  {
    id: 'expediente',
    labelTop: 'INGESTA',
    labelBottom: 'FACTURA',
    x: 180,
    y: 236,
    dotX: 180,
    dotY: 180,
    peak: 0.0,
    align: 'start',
  },
  {
    id: 'hitl',
    labelTop: 'FILTRA',
    labelBottom: 'CAPÍTULOS SA',
    x: 440,
    y: 52,
    dotX: 440,
    dotY: 96,
    peak: 0.1569,
    align: 'start',
  },
  {
    id: 'rgi',
    labelTop: 'APLICA',
    labelBottom: 'RGI 1–6',
    x: 740,
    y: 136,
    dotX: 740,
    dotY: 180,
    peak: 0.3351,
    align: 'start',
  },
  {
    id: 'dictamen',
    labelTop: 'EMITE',
    labelBottom: 'NCM 10 DÍGITOS',
    x: 1020,
    y: 236,
    dotX: 1020,
    dotY: 180,
    peak: 0.4977,
    align: 'end',
  },
];
