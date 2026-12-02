import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingLoopHero } from '../organisms/LandingLoopHero';
import { LandingWorkflowSection } from '../organisms/LandingWorkflowSection';
import { LandingLoopSvg } from './LandingLoopSvg';
import { LandingNeuralGraphSvg } from './LandingNeuralGraphSvg';
import { LOOP_STAGES, NEURAL_STAGES } from './landing-loop-data';

describe('Haforis Hero Loop & Workflow Neural Graph', () => {
  const baseProps = () => ({
    pathRef: createRef<SVGPathElement>(),
    trailRef: createRef<SVGPathElement>(),
    glowRef: createRef<SVGCircleElement>(),
    dotRef: createRef<SVGCircleElement>(),
    activeStageIndex: 0,
    onJumpToStage: vi.fn(),
  });

  it('renders LandingLoopSvg with monumental HAF and RIS flanks and Lupi runner', () => {
    render(<LandingLoopSvg {...baseProps()} />);

    const svg = screen.getByRole('img', { name: /Ciclo continuo de Haforis/i });
    expect(svg).toBeInTheDocument();
    const hFlank = svg.querySelector('[data-loop-flank="HAF"]');
    const sFlank = svg.querySelector('[data-loop-flank="RIS"]');
    expect(hFlank?.textContent?.trim()).toBe('HAF');
    expect(sFlank?.textContent?.trim()).toBe('RIS');
    expect(svg.querySelector('[data-lupi-runner="haforis"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: /INGESTA EXPEDIENTE/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /DETECTA VACÍOS TÉCNICOS/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /APLICA MOTOR RGI 1–6/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /EMITE DICTAMEN Y SÁBANA/i })).toBeInTheDocument();
  });

  it('places RGI before Dictamen in LOOP_STAGES, separates loop labels vertically, and keeps visible focus indicator', () => {
    const expediente = LOOP_STAGES.find((s) => s.id === 'expediente');
    const hitl = LOOP_STAGES.find((s) => s.id === 'hitl');
    const rgi = LOOP_STAGES.find((s) => s.id === 'rgi');
    const dictamen = LOOP_STAGES.find((s) => s.id === 'dictamen');
    expect(expediente).toBeDefined();
    expect(hitl).toBeDefined();
    expect(rgi).toBeDefined();
    expect(dictamen).toBeDefined();
    expect(rgi!.peak).toBeLessThan(dictamen!.peak);
    expect(rgi!.dotX).toBe(755);
    expect(rgi!.dotY).toBe(55);
    expect(rgi!.y).not.toBe(dictamen!.y);
    expect(expediente!.y).not.toBe(hitl!.y);

    render(<LandingLoopSvg {...baseProps()} />);
    const stageButtons = screen.getAllByRole('button');
    expect(stageButtons).toHaveLength(4);
    for (const btn of stageButtons) {
      expect(btn.getAttribute('class')).not.toContain('focus-visible:outline-none');
      expect(btn.getAttribute('class')).toContain('focus-visible:outline-');
    }
  });

  it('renders LandingLoopHero without prototype variant switcher', () => {
    render(<LandingLoopHero />);

    expect(screen.getByRole('img', { name: /Ciclo continuo de Haforis/i })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /Concepto visual del ciclo/i })).toBeNull();
  });

  it('renders LandingNeuralGraphSvg inside LandingWorkflowSection', () => {
    render(<LandingWorkflowSection />);

    expect(screen.getByRole('group', { name: /Grafo neural RGI de Haforis/i })).toBeInTheDocument();
    expect(screen.getByText('De la factura al dictamen firmado en 3 pasos')).toBeInTheDocument();
  });

  it('renders standalone LandingNeuralGraphSvg with accurate peaks and full-node interactive controls', () => {
    const props = baseProps();
    render(<LandingNeuralGraphSvg {...props} />);

    const svg = screen.getByRole('group', { name: /Grafo neural RGI de Haforis/i });
    expect(svg.querySelectorAll('[data-neural-node]').length).toBeGreaterThanOrEqual(10);

    // Exact closed-path arc-length positions for NEURAL_STAGES
    expect(NEURAL_STAGES[0]?.peak).toBe(0);
    expect(NEURAL_STAGES[1]?.peak).toBeCloseTo(0.1569, 3);
    expect(NEURAL_STAGES[2]?.peak).toBeCloseTo(0.3351, 3);
    expect(NEURAL_STAGES[3]?.peak).toBeCloseTo(0.4977, 3);

    // Exactly 4 focusable controls (one per primary stage)
    expect(screen.getAllByRole('button')).toHaveLength(4);

    // Clicking the outer circle of primary node 10 (EMITE at 1020,180) triggers stage 3
    const emiteNode = svg.querySelector('[data-neural-node="10"]');
    const emiteCircle = emiteNode?.querySelector('circle');
    expect(emiteCircle).not.toBeNull();
    fireEvent.click(emiteCircle!);
    expect(props.onJumpToStage).toHaveBeenCalledWith(3);

    // Clicking a secondary decorative node (index 2) does not trigger selection
    props.onJumpToStage.mockClear();
    const secondaryNode = svg.querySelector('[data-neural-node="2"]');
    expect(secondaryNode).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(secondaryNode!);
    expect(props.onJumpToStage).not.toHaveBeenCalled();
  });
});
