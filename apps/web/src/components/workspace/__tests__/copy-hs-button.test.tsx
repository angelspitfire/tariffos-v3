// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CopyHsButton } from '../atoms/CopyHsButton';
import { VerdictExecutiveSummary } from '../molecules/VerdictExecutiveSummary';

describe('CopyHsButton', () => {
  it('renders and exposes dot-separated tariff codes with translate="no"', () => {
    render(<CopyHsButton hsCode="8471309090" />);
    const button = screen.getByRole('button', { name: 'Copiar código 8471.30.90.90' });
    expect(button.textContent).toContain('8471.30.90.90');
    const codeSpan = screen.getByText('8471.30.90.90');
    expect(codeSpan).toHaveAttribute('translate', 'no');
  });

  it('stops click propagation so parent row selection is not triggered', async () => {
    const user = userEvent.setup();
    const onParentClick = vi.fn();

    render(
      <div role="button" tabIndex={0} onClick={onParentClick} onKeyDown={() => {}}>
        <CopyHsButton hsCode="8504.40.90.00" />
      </div>,
    );

    await user.click(screen.getByRole('button', { name: 'Copiar código 8504.40.90.00' }));
    expect(onParentClick).not.toHaveBeenCalled();
  });

  it('shows error feedback instead of Copiado when clipboard write rejects', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'));

    render(<CopyHsButton hsCode="8471309090" />);
    await user.click(screen.getByRole('button', { name: 'Copiar código 8471.30.90.90' }));

    expect(screen.queryByText('Copiado')).not.toBeInTheDocument();
    expect(screen.getByText('No se pudo copiar')).toBeInTheDocument();
  });

  it('ignores older clipboard failure when a newer copy succeeds', async () => {
    const user = userEvent.setup();
    let rejectFirst!: (err: Error) => void;
    const firstPromise = new Promise<void>((_, reject) => {
      rejectFirst = reject;
    });
    const writeSpy = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce(undefined);

    render(<CopyHsButton hsCode="8471309090" />);
    const btn = screen.getByRole('button', { name: 'Copiar código 8471.30.90.90' });

    await user.click(btn);
    await user.click(btn);
    expect(screen.getByText('Copiado')).toBeInTheDocument();

    rejectFirst(new Error('stale failure'));
    await Promise.resolve();
    expect(screen.getByText('Copiado')).toBeInTheDocument();
    expect(screen.queryByText('No se pudo copiar')).not.toBeInTheDocument();
    writeSpy.mockRestore();
  });
});

describe('VerdictExecutiveSummary', () => {
  it('renders a single toggle button plus a separate copy button with honest clipboard error feedback', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'));

    render(
      <VerdictExecutiveSummary
        hsCode="8504.40.90.00"
        points={[
          {
            title: 'Control OGA',
            risk: 'Retención en aduana',
            recommendation: 'Validar SENCAMER antes del embarque',
            severity: 'medium',
          },
        ]}
      />,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: /Copiar/i }));
    expect(screen.queryByText('Copiado')).not.toBeInTheDocument();
    expect(screen.getByText('No se pudo copiar')).toBeInTheDocument();
  });

  it('ignores older clipboard failure when a newer copy succeeds', async () => {
    const user = userEvent.setup();
    let rejectFirst!: (err: Error) => void;
    const firstPromise = new Promise<void>((_, reject) => {
      rejectFirst = reject;
    });
    const writeSpy = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce(undefined);

    render(<CopyHsButton hsCode="8471309090" />);
    const btn = screen.getByRole('button', { name: 'Copiar código 8471.30.90.90' });

    await user.click(btn);
    await user.click(btn);
    expect(screen.getByText('Copiado')).toBeInTheDocument();

    rejectFirst(new Error('stale failure'));
    await Promise.resolve();
    expect(screen.getByText('Copiado')).toBeInTheDocument();
    expect(screen.queryByText('No se pudo copiar')).not.toBeInTheDocument();
    writeSpy.mockRestore();
  });
});
