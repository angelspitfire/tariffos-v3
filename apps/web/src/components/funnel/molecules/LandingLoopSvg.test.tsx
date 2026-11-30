import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingLoopHero } from '../organisms/LandingLoopHero';
import { LandingBracketLoopSvg } from './LandingBracketLoopSvg';
import { LandingLoopSvg } from './LandingLoopSvg';
import { LandingNeuralGraphSvg } from './LandingNeuralGraphSvg';
import { LandingPortalPrismSvg } from './LandingPortalPrismSvg';
import { LandingPureLoopSvg } from './LandingPureLoopSvg';
import { LandingStitchLoopSvg } from './LandingStitchLoopSvg';

describe('Landing animation concepts', () => {
  const baseProps = () => ({
    pathRef: createRef<SVGPathElement>(),
    trailRef: createRef<SVGPathElement>(),
    glowRef: createRef<SVGCircleElement>(),
    dotRef: createRef<SVGCircleElement>(),
    activeStageIndex: 0,
    onJumpToStage: vi.fn(),
  });

  it('renders LandingNeuralGraphSvg with RGI neural nodes and active route', () => {
    render(<LandingNeuralGraphSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Grafo neural RGI de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-neural-node]').length).toBeGreaterThanOrEqual(10);
  });

  it('renders LandingPortalPrismSvg with Haforis portal pillars and aligned output layers', () => {
    render(<LandingPortalPrismSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Portal prisma de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-portal-pillar]')).toHaveLength(2);
    expect(svg.querySelectorAll('[data-prism-layer]')).toHaveLength(4);
  });

  it('renders the frosted infinity variants and switches cleanly in LandingLoopHero', () => {
    render(<LandingLoopHero />);

    expect(screen.getByRole('img', { name: /Grafo neural RGI de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Portal |–|' }));
    expect(screen.getByRole('img', { name: /Portal prisma de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Stitch |-|' }));
    expect(screen.getByRole('img', { name: /Ciclo Stitch de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Isotipo |-|' }));
    expect(screen.getByRole('img', { name: /Ciclo continuo de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Solo infinito' }));
    expect(screen.getByRole('img', { name: /Ciclo puro de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Corchetes [ ∞ ]' }));
    expect(screen.getByRole('img', { name: /Ciclo enmarcado de Haforis/i })).toBeInTheDocument();
  });

  it('renders standalone frosted loop variants', () => {
    render(<LandingLoopSvg {...baseProps()} />);
    render(<LandingPureLoopSvg {...baseProps()} />);
    render(<LandingBracketLoopSvg {...baseProps()} />);
    render(<LandingStitchLoopSvg {...baseProps()} />);
    expect(screen.getByRole('img', { name: /Ciclo Stitch de Haforis/i })).toBeInTheDocument();
  });
});
