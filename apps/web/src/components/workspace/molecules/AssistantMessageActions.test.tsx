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

  it('announces an accessible failure message when Clipboard API is unavailable or writeText rejects', async () => {
    const user = userEvent.setup();

    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });

    const { rerender } = render(<AssistantMessageActions text="Sin portapapeles" />);
    await user.click(screen.getByRole('button', { name: /Copiar respuesta/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/No se pudo copiar/i);

    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    rerender(<AssistantMessageActions key="reject" text="Error de permisos" />);
    await user.click(screen.getByRole('button', { name: /Copiar respuesta|No se pudo copiar/i }));
    expect(writeText).toHaveBeenCalledWith('Error de permisos');
    expect(screen.getByRole('status')).toHaveTextContent(/No se pudo copiar/i);
  });
});
