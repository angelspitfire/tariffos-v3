import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LandingPinnedJourney } from '../organisms/LandingPinnedJourney';

describe('LandingPinnedJourney (Phase 4)', () => {
  it('renders #como-funciona with 4 interactive steps and switches active scene on click', () => {
    const { container } = render(<LandingPinnedJourney />);

    const section = container.querySelector('section#como-funciona');
    expect(section).not.toBeNull();

    const step1 = screen.getByRole('button', { name: /Lee la factura/i });
    const step3 = screen.getByRole('button', { name: /Verifica los 10 dígitos/i });
    const step4 = screen.getByRole('button', { name: /Prepara el dictamen/i });

    expect(step1).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(/factura_0842\.pdf/i)).toBeInTheDocument();

    fireEvent.click(step3);
    expect(step3).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(/Verificación contra Arancel 2026/i)).toBeInTheDocument();

    fireEvent.click(step4);
    expect(step4).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(/Dictamen EXP-2026-0842/i)).toBeInTheDocument();
  });
});
