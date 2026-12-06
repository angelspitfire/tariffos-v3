import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

import { VE_LANDING_CONFIG } from '@/lib/funnel/country-landings';
import { createConvergingParticles } from '@/lib/funnel/hero-particle-targets';
import { LandingHero } from '../organisms/LandingHero';

describe('Dynamic Hero Stage (Phase 2)', () => {
  it('renders quick-try sample chips in the hero and jumps to #demo with the selected case', () => {
    const scrollIntoView = vi.fn();
    render(<LandingHero config={VE_LANDING_CONFIG} />);

    const demoSection = document.getElementById('demo');
    expect(demoSection).not.toBeNull();
    if (demoSection) {
      demoSection.scrollIntoView = scrollIntoView;
    }

    const laptopChips = screen.getAllByRole('button', { name: /^Laptop Dell Latitude i7$/ });
    fireEvent.click(laptopChips[0]!);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    const input = screen.getByLabelText('Describe una mercancía para probar Haforis') as HTMLInputElement;
    expect(input.value).toMatch(/Laptop Dell Latitude i7/i);
  });

  it('keeps primary and secondary CTAs visible in the hero footer without hardcoding dark theme', () => {
    const { container } = render(<LandingHero config={VE_LANDING_CONFIG} />);
    const heroSection = container.querySelector('section');
    expect(heroSection).not.toBeNull();
    expect(heroSection?.className).not.toMatch(/\bdark\b/);
    expect(screen.getByRole('button', { name: /Activar Piloto Operativo/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Solicitar demo con tu factura/i })).toBeInTheDocument();
  });

  it('generates orbital particles outside the center text zone with target points split by national subheading', () => {
    const targets = [
      { x: 300, y: 400, nat: false },
      { x: 700, y: 400, nat: true },
    ];
    const particles = createConvergingParticles(1440, 900, targets, false);
    expect(particles.length).toBeGreaterThan(targets.length);
    expect(particles.every((p) => p.rx >= 380 && p.ry >= 260)).toBe(true);
    expect(particles.some((p) => p.target?.nat === true)).toBe(true);
    expect(particles.some((p) => p.target?.nat === false)).toBe(true);
  });
});
