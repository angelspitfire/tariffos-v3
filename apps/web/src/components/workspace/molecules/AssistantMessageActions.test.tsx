// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssistantMessageActions } from './AssistantMessageActions';

describe('AssistantMessageActions', () => {
  it('copies assistant text to clipboard and announces copied confirmation', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<AssistantMessageActions text="Partida sugerida: 8504.40.90.00" />);

    const copyBtn = screen.getByRole('button', { name: /Copiar respuesta/i });
    await user.click(copyBtn);

    expect(writeText).toHaveBeenCalledWith('Partida sugerida: 8504.40.90.00');
    expect(screen.getByRole('button', { name: /Respuesta copiada/i })).toBeInTheDocument();
  });

  it('invokes onRetry when the retry button is clicked', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(<AssistantMessageActions text="Respuesta" onRetry={onRetry} />);

    await user.click(screen.getByRole('button', { name: /Reintentar respuesta/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
