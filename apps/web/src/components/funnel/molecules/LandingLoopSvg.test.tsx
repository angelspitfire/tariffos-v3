import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingLoopHero } from '../organisms/LandingLoopHero';
import { LandingWorkflowSection } from '../organisms/LandingWorkflowSection';
import { LandingLoopSvg } from './LandingLoopSvg';
import { LandingNeuralGraphSvg } from './LandingNeuralGraphSvg';

describe('Haforis Hero Loop & Workflow Neural Graph', () => {
  const baseProps = () => ({
    pathRef: createRef<SVGPathElement>(),
    trailRef: createRef<SVGPathElement>(),
    glowRef: createRef<SVGCircleElement>(),
    dotRef: createRef<SVGCircleElement>(),
    activeStageIndex: 0,
    onJumpToStage: vi.fn(),
  });

  it('renders LandingLoopSvg with monumental H and S flanks and Lupi runner', () => {
    render(<LandingLoopSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Ciclo continuo de Haforis/i });
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveTextContent('H');
    expect(svg).toHaveTextContent('S');
    expect(svg.querySelector('[data-lupi-runner="haforis"]')).not.toBeNull();
  });

  it('renders LandingLoopHero without prototype variant switcher', () => {
    render(<LandingLoopHero />);

    expect(screen.getByRole('img', { name: /Ciclo continuo de Haforis/i })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Concepto visual del ciclo/i })).toBeNull();
  });

  it('renders LandingNeuralGraphSvg inside LandingWorkflowSection', () => {
    render(<LandingWorkflowSection />);

    expect(screen.getByRole('img', { name: /Grafo neural RGI de Haforis/i })).toBeInTheDocument();
    expect(screen.getByText('De la factura al dictamen firmado en 3 pasos')).toBeInTheDocument();
  });

  it('renders standalone LandingNeuralGraphSvg with RGI nodes', () => {
    render(<LandingNeuralGraphSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Grafo neural RGI de Haforis/i });
    expect(svg.querySelectorAll('[data-neural-node]').length).toBeGreaterThanOrEqual(10);
  });
});
