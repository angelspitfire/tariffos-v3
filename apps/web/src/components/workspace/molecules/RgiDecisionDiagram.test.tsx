// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
    const diagramSvg = screen.getByRole('img', { name: /Diagrama de decisión RGI de 0901\.21\.00\.20/i });
    expect(winningNodes.length).toBeGreaterThanOrEqual(3);
    expect(secondaryNodes.length).toBe(1);
    expect(diagramSvg.style.minWidth).toBe('620px');

    for (const node of container.querySelectorAll('g[role="button"]')) {
      const cls = node.getAttribute('class') ?? '';
      expect(cls).toContain('focus-visible:outline-none');
      expect(cls).not.toMatch(/(?:^|\s)outline-none(?:\s|$)/);
      const firstRect = node.querySelector('rect');
      expect(firstRect?.getAttribute('class') ?? '').toContain('group-focus-visible:stroke-accent-brand');
    }
  });

  it('enforces legible mobile minWidth in compact mode so SVG text does not shrink below readable size', () => {
    render(
      <RgiDecisionDiagram
        variant="compact"
        hsCode="8504.22.00.00"
        confidencePct={95}
        rgiSteps={[
          { rule: 'RGI 1', application: 'Partida 85.04', conclusion: 'Partida 85.04' },
          { rule: 'RGI 6', application: 'Subpartida 8504.22', conclusion: '8504.22.00.00' },
        ]}
      />,
    );

    const diagramSvg = screen.getByRole('img', { name: /Diagrama de decisión RGI de 8504\.22\.00\.00/i });
    expect(diagramSvg.style.minWidth).toBe('660px');
    expect(screen.queryByText(/Ruta óptima iluminada/i)).toBeNull();
    expect(diagramSvg.parentElement?.className).toContain('bg-surface-muted/30');
    expect(diagramSvg.parentElement?.className).not.toContain('radial-gradient');
    expect(screen.getByText('Partida 85.04')).toBeInTheDocument();
    expect(screen.getByText('RGI 1')).toBeInTheDocument();
    expect(screen.getByText('RGI 6')).toBeInTheDocument();

    render(
      <RgiDecisionDiagram
        variant="compact"
        hsCode="8504.22.00.00"
        confidencePct={95}
        rgiSteps={[{ rule: 'RGI 1', application: 'Partida 85.04', conclusion: '8504.22.00.00' }]}
      />,
    );
    const shortSvgs = screen.getAllByRole('img', { name: /Diagrama de decisión RGI de 8504\.22\.00\.00/i });
    expect(shortSvgs[1]?.style.minWidth).toBe('520px');
  });

  it('renders SVG expanded by default in embedded compact mode and collapses/re-expands on 1 click', async () => {
    const user = userEvent.setup();
    render(
      <RgiDecisionDiagram
        embedded
        variant="compact"
        hsCode="8504.22.00.00"
        confidencePct={95}
        rgiSteps={[
          { rule: 'RGI 1', application: 'Partida 85.04', conclusion: 'Partida 85.04' },
          { rule: 'RGI 6', application: 'Subpartida 8504.22', conclusion: '8504.22.00.00' },
        ]}
      />,
    );

    expect(screen.getByRole('img', { name: /Diagrama de decisión RGI de 8504\.22\.00\.00/i })).toBeInTheDocument();
    const hideBtn = screen.getByRole('button', { name: /Ocultar diagrama/i });
    expect(hideBtn).toHaveAttribute('aria-expanded', 'true');

    await user.click(hideBtn);
    expect(screen.getByText(/Recorrido RGI:/i)).toBeInTheDocument();
    expect(screen.getByText('RGI 1 → RGI 6')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Diagrama de decisión RGI/i })).toBeNull();

    const showBtn = screen.getByRole('button', { name: /Ver diagrama/i });
    expect(showBtn).toHaveAttribute('aria-expanded', 'false');
    await user.click(showBtn);
    expect(screen.getByRole('img', { name: /Diagrama de decisión RGI de 8504\.22\.00\.00/i })).toBeInTheDocument();
  });
});
