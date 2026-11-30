import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingLoopHero } from '../organisms/LandingLoopHero';
import { LandingBracketLoopSvg } from './LandingBracketLoopSvg';
import { LandingHarmonicSearchSvg } from './LandingHarmonicSearchSvg';
import { LandingLoopSvg } from './LandingLoopSvg';
import { LandingPureLoopSvg } from './LandingPureLoopSvg';
import { LandingStitchLoopSvg } from './LandingStitchLoopSvg';

describe('Landing frosted infinity loop proposals', () => {
  const baseProps = () => ({
    pathRef: createRef<SVGPathElement>(),
    trailRef: createRef<SVGPathElement>(),
    glowRef: createRef<SVGCircleElement>(),
    dotRef: createRef<SVGCircleElement>(),
    activeStageIndex: 0,
    onJumpToStage: vi.fn(),
  });

  it('renders LandingLoopSvg with frosted Haforis pillars', () => {
    render(<LandingLoopSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Ciclo continuo de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-pillar="haforis"]')).toHaveLength(2);
  });

  it('renders LandingPureLoopSvg with no lateral shapes', () => {
    render(<LandingPureLoopSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Ciclo puro de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-pillar]')).toHaveLength(0);
    expect(svg.querySelectorAll('[data-bracket]')).toHaveLength(0);
  });

  it('renders LandingBracketLoopSvg with frosted framing brackets', () => {
    render(<LandingBracketLoopSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Ciclo enmarcado de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-bracket="haforis"]')).toHaveLength(2);
  });

  it('renders LandingStitchLoopSvg with blue-cored frosted pillars and INGRESO/EMISIÓN labels', () => {
    render(<LandingStitchLoopSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Ciclo Stitch de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-stitch-pillar="haforis"]')).toHaveLength(2);
    expect(svg).toHaveTextContent('INGRESO');
    expect(svg).toHaveTextContent('EMISIÓN');
  });

  it('renders LandingHarmonicSearchSvg with abstract HS convergence arcs and focal ring', () => {
    render(<LandingHarmonicSearchSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Búsqueda armónica de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-hs-branch]')).toHaveLength(2);
    expect(svg.querySelector('[data-focal="haforis-search"]')).not.toBeNull();
  });

  it('allows switching between all frosted infinity proposals in LandingLoopHero', () => {
    render(<LandingLoopHero />);

    expect(screen.getByRole('img', { name: /Búsqueda armónica de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Stitch |-|' }));
    expect(screen.getByRole('img', { name: /Ciclo Stitch de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Isotipo |-|' }));
    expect(screen.getByRole('img', { name: /Ciclo continuo de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Solo infinito' }));
    expect(screen.getByRole('img', { name: /Ciclo puro de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Corchetes [ ∞ ]' }));
    expect(screen.getByRole('img', { name: /Ciclo enmarcado de Haforis/i })).toBeInTheDocument();
  });
});
