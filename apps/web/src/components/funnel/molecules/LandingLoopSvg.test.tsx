import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingLoopSvg } from './LandingLoopSvg';

describe('LandingLoopSvg', () => {
  it('renders H and S (Harmonized System) flanking the infinity loop with Haforis label', () => {
    render(
      <LandingLoopSvg
        pathRef={createRef()}
        trailRef={createRef()}
        glowRef={createRef()}
        dotRef={createRef()}
        activeStageIndex={0}
        onJumpToStage={vi.fn()}
      />,
    );

    const svg = screen.getByRole('img', {
      name: /Ciclo continuo de Haforis/i,
    });
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveTextContent('H');
    expect(svg).toHaveTextContent('S');
    expect(svg.querySelector('text[aria-hidden="true"]')?.textContent?.trim()).toBe('H');
  });
});
