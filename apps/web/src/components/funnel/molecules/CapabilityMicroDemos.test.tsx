import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QuestionCycleDemo, RegimeMarqueeDemo } from './CapabilityMicroDemos';

describe('CapabilityMicroDemos accessibility controls', () => {
  it('provides a pause/resume toggle on QuestionCycleDemo without aria-pressed', async () => {
    const user = userEvent.setup();
    render(<QuestionCycleDemo />);

    const toggle = screen.getByRole('button', { name: /Pausar rotación/i });
    expect(toggle).not.toHaveAttribute('aria-pressed');

    await user.click(toggle);
    expect(screen.getByRole('button', { name: /Reanudar rotación/i })).toBeInTheDocument();
  });

  it('provides a pause/resume toggle on RegimeMarqueeDemo and sets data-paused', async () => {
    const user = userEvent.setup();
    const { container } = render(<RegimeMarqueeDemo />);

    const shell = container.querySelector('.haforis-marquee-shell');
    expect(shell).toHaveAttribute('data-paused', 'false');

    const toggle = screen.getByRole('button', { name: /Pausar carrusel/i });
    expect(toggle).not.toHaveAttribute('aria-pressed');

    await user.click(toggle);
    expect(shell).toHaveAttribute('data-paused', 'true');
    expect(screen.getByRole('button', { name: /Reanudar carrusel/i })).toBeInTheDocument();
  });
});
