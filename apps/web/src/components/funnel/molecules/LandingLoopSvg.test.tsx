import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingLoopHero } from '../organisms/LandingLoopHero';
import { LandingContainerFlowSvg } from './LandingContainerFlowSvg';
import { LandingDocSearchSvg } from './LandingDocSearchSvg';
import { LandingHaforisHybridSvg } from './LandingHaforisHybridSvg';
import { LandingLoopSvg } from './LandingLoopSvg';

describe('Landing loop animation variants', () => {
  const baseProps = () => ({
    pathRef: createRef<SVGPathElement>(),
    trailRef: createRef<SVGPathElement>(),
    glowRef: createRef<SVGCircleElement>(),
    dotRef: createRef<SVGCircleElement>(),
    activeStageIndex: 0,
    onJumpToStage: vi.fn(),
  });

  it('renders LandingLoopSvg with Haforis pillars flanking the infinity loop', () => {
    render(<LandingLoopSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Ciclo continuo de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-pillar="haforis"]')).toHaveLength(2);
    expect(svg.querySelector('text[aria-hidden="true"]')).toBeNull();
  });

  it('renders LandingDocSearchSvg with document cards and magnifying glass', () => {
    render(<LandingDocSearchSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Búsqueda documental de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelector('[data-lens="haforis-search"]')).not.toBeNull();
  });

  it('renders LandingContainerFlowSvg with stylized containers along the flow', () => {
    render(<LandingContainerFlowSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Flujo de contenedores de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-container="haforis"]')).toHaveLength(3);
  });

  it('renders LandingHaforisHybridSvg combining infinity loop, logo pillars, and magnifying glass', () => {
    render(<LandingHaforisHybridSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Ciclo híbrido de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg.querySelectorAll('[data-pillar="haforis-ink"]')).toHaveLength(2);
    expect(svg.querySelector('[data-lens="haforis-hybrid"]')).not.toBeNull();
  });

  it('allows switching between all 4 animation concepts in LandingLoopHero', () => {
    render(<LandingLoopHero />);

    expect(screen.getByRole('img', { name: /Ciclo híbrido de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Isotipo |-|' }));
    expect(screen.getByRole('img', { name: /Ciclo continuo de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Lupa y documentos' }));
    expect(screen.getByRole('img', { name: /Búsqueda documental de Haforis/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Contenedores' }));
    expect(screen.getByRole('img', { name: /Flujo de contenedores de Haforis/i })).toBeInTheDocument();
  });
});
