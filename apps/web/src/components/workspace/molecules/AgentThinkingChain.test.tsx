// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgentThinkingChain } from './AgentThinkingChain';

describe('AgentThinkingChain', () => {
  it('shows animated Haforis seal avatar, live thinking label, and elapsed seconds while running', () => {
    vi.useFakeTimers();
    try {
      const { container } = render(
        <AgentThinkingChain isRunning={true} reasoningText="" toolItems={[]} hasVisibleText={false} />,
      );

      expect(screen.getByText('Analizando consulta…')).toBeInTheDocument();
      const seal = container.querySelector('[data-haforis-seal-state="thinking"]');
      expect(seal).not.toBeNull();
      expect(container.querySelector('[data-haforis-thinking-ring]')).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByText('3s')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps chain of thought collapsed by default while streaming reasoning and expands on click', async () => {
    const user = userEvent.setup();
    render(
      <AgentThinkingChain
        isRunning={true}
        reasoningText="Evaluando Capítulo 85 y comparando 8504.21 vs 8504.33."
        toolItems={[
          {
            toolCallId: 'tc-1',
            toolName: 'classify_item',
            completed: false,
            preliminaryPhase: 'Aplicando RGI 1→6 y notas legales…',
          },
        ]}
        hasVisibleText={false}
      />,
    );

    const toggle = screen.getByRole('button', { name: /Aplicando RGI 1→6 y notas legales…/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Evaluando Capítulo 85/i)).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Evaluando Capítulo 85/i)).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('renders settled collapsed chain of thought with idle seal and reveals reasoning + tool history on expand', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AgentThinkingChain
        isRunning={false}
        reasoningText="Confirmada subpartida 8504.40.90.00 por RGI 1 y RGI 6."
        toolItems={[
          { toolCallId: 'tc-1', toolName: 'search_tariff', completed: true, args: { query: 'Inversor solar' } },
          { toolCallId: 'tc-2', toolName: 'classify_item', completed: true, args: { hsCode: '8504.40.90.00' } },
        ]}
        hasVisibleText={true}
      />,
    );

    expect(container.querySelector('[data-haforis-seal-state="idle"]')).not.toBeNull();
    const toggle = screen.getByRole('button', { name: /Completado · 2 pasos/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Confirmada subpartida 8504\.40\.90\.00/i)).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Confirmada subpartida 8504\.40\.90\.00/i)).toBeInTheDocument();
    const list = screen.getByRole('list', { name: /Historial de pasos del agente/i });
    expect(list).toHaveTextContent('Arancel consultado');
    expect(list).toHaveTextContent('Clasificación completada');
  });

  it('shows live streaming indicator even while visible text is already streaming', () => {
    render(
      <AgentThinkingChain isRunning={true} reasoningText="" toolItems={[]} hasVisibleText={true} />,
    );

    expect(screen.getByText('Redactando respuesta…')).toBeInTheDocument();
  });

  it('renders nothing when settled with no reasoning and no visible tool steps', () => {
    const { container } = render(
      <AgentThinkingChain isRunning={false} reasoningText="" toolItems={[]} hasVisibleText={true} />,
    );
    expect(container.firstChild).toBeNull();
  });
});
