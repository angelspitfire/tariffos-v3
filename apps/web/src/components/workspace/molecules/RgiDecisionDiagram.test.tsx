// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RgiDecisionDiagram } from './RgiDecisionDiagram';

describe('RgiDecisionDiagram', () => {
  it('illuminates the highest-probability RGI path and renders muted diverging branches', () => {
    const { container } = render(
      <RgiDecisionDiagram
        variant="detailed"
        hsCode="0901.21.00.20"
        confidencePct={95}
        rgiSteps={[
          { rule: 'RGI 1', application: 'Partida 09.01 café tostado', conclusion: 'Partida 09.01' },
          { rule: 'RGI 6', application: 'Subpartida 0901.21 sin descafeinar, molido', conclusion: '0901.21.00.20' },
        ]}
        candidates={[
          {
            hsCode: '0901.21.00.20',
            title: 'Café tostado sin descafeinar molido',
            adValoremPercent: 40,
            legalRegime: 'RL-5',
            rgiRationale: 'RGI 1 y RGI 6',
            confidencePct: 95,
            pros: 'Tostado y molido',
            cons: 'Ninguno',
            recommended: true,
          },
          {
            hsCode: '0901.21.00.10',
            title: 'Café tostado en grano',
            adValoremPercent: 40,
            legalRegime: 'RL-5',
            rgiRationale: 'RGI 6 descarta presentación en grano',
            confidencePct: 18,
            pros: 'Misma subpartida',
            cons: 'El producto viene molido',
            recommended: false,
          },
        ]}
      />,
    );

    expect(screen.getByRole('img', { name: /Diagrama de decisión RGI de 0901\.21\.00\.20/i })).toBeInTheDocument();
    expect(screen.getByText(/Mayor probabilidad/i)).toBeInTheDocument();
    expect(screen.getByText(/95%/)).toBeInTheDocument();
    expect(screen.getByText('0901.21.00.10')).toBeInTheDocument();
    expect(screen.getByText(/18%/)).toBeInTheDocument();

    const winningNodes = container.querySelectorAll('[data-winning-path="true"]');
    const secondaryNodes = container.querySelectorAll('[data-winning-path="false"]');
    const svg = container.querySelector('svg');
    const winningEdges = container.querySelectorAll('[data-winning-edge="true"]');
    const divergingEdges = container.querySelectorAll('[data-winning-edge="false"]');
    expect(svg).not.toBeNull();
    expect(winningEdges.length).toBeGreaterThanOrEqual(2);
    expect(divergingEdges.length).toBe(1);
    expect(winningNodes.length).toBeGreaterThanOrEqual(3);
    expect(secondaryNodes.length).toBe(1);
  });
});
