import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VE_LANDING_CONFIG } from '@/lib/funnel/country-landings';
import { LandingCapabilitiesRows } from '../organisms/LandingCapabilitiesRows';
import { LandingFaqFooter } from '../organisms/LandingFaqFooter';

describe('LandingCapabilitiesRows and Footer Horizon (Phase 5)', () => {
  it('renders #capacidades with the 3 capability rows and micro-demo metrics', () => {
    const { container } = render(<LandingCapabilitiesRows />);

    expect(container.querySelector('section#capacidades')).not.toBeNull();
    expect(screen.getByText(/Pregunta en vez de adivinar/i)).toBeInTheDocument();
    expect(screen.getByText(/Regímenes legales en el mismo paso/i)).toBeInTheDocument();
    expect(screen.getByText(/Lotes completos, no línea por línea/i)).toBeInTheDocument();
    expect(screen.getByText('6.541')).toBeInTheDocument();
    expect(screen.getByText(/Lote LG-1187/i)).toBeInTheDocument();
  });

  it('renders the monumental check-seal + haforis. lockup once and keeps the footer tag in LandingFaqFooter', () => {
    const { container } = render(<LandingFaqFooter config={VE_LANDING_CONFIG} />);
    expect(container.querySelector('svg[data-footer-seal="true"]')).toBeInTheDocument();
    expect(container.textContent?.match(/haforis\.(?!com)/g) ?? []).toHaveLength(1);
    expect(screen.getByText(VE_LANDING_CONFIG.footerTag)).toBeInTheDocument();
    expect(container.textContent).toMatch(/Haforis\s*\(antes TariffOS\)/i);
  });

  it('hides /scanner links from LandingCapabilitiesRows and LandingFaqFooter while unlisted', () => {
    const { container: capContainer } = render(<LandingCapabilitiesRows />);
    expect(capContainer.querySelector('a[href="/scanner"]')).toBeNull();

    const { container: footerContainer } = render(<LandingFaqFooter config={VE_LANDING_CONFIG} />);
    expect(footerContainer.querySelector('a[href="/scanner"]')).toBeNull();
  });
});
