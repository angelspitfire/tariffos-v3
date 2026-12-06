import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));
import {
  GLOBAL_LANDING_CONFIG,
  VE_LANDING_CONFIG,
} from '@/lib/funnel/country-landings';
import { BrandMark } from '../atoms/BrandMark';
import { LandingFaqFooter } from '../organisms/LandingFaqFooter';
import { LandingHero } from '../organisms/LandingHero';
import { PublicMarketingShell } from '../organisms/PublicMarketingShell';

describe('Landing SEO DOM spacing and CRO invariants', () => {
  it('separates Haforis wordmark and badge text with whitespace in BrandMark', () => {
    const { container } = render(<BrandMark showBadge badgeText="RGI 1 a 6, VE-SENIAT" />);
    expect(container.textContent).not.toContain('haforis.RGI');
    expect(container.textContent).toContain('haforis. RGI 1 a 6, VE-SENIAT');
  });

  it('renders a single Iniciar sesión link pointing to /login when logged out', () => {
    window.localStorage.clear();
    render(
      <PublicMarketingShell activeEditionSlug="ve">
        <div>Contenido</div>
      </PublicMarketingShell>,
    );
    const loginLink = screen.getByRole('link', { name: 'Iniciar sesión' });
    expect(loginLink).toHaveAttribute('href', '/login');
    expect(loginLink.className).not.toMatch(/\bhidden\b/);
  });

  it('keeps Piloto Operativo non-expiring credit copy consistent across Global and VE FAQs', () => {
    const globalPilotFaq = GLOBAL_LANDING_CONFIG.faqItems.find((item) =>
      item.q.includes('Piloto Operativo'),
    );
    const vePilotFaq = VE_LANDING_CONFIG.faqItems.find((item) =>
      item.a.includes('Piloto Operativo'),
    );
    expect(globalPilotFaq?.a).toMatch(/sin (fecha de )?vencimiento/i);
    expect(globalPilotFaq?.a).not.toMatch(/dictámenes PDF por 30 días/i);
    expect(vePilotFaq?.a).toMatch(/sin (fecha de )?vencimiento/i);
  });

  it('clarifies the Haforis / TariffOS brand bridge in LandingFaqFooter', () => {
    const { container } = render(<LandingFaqFooter config={VE_LANDING_CONFIG} />);
    expect(container.textContent).toMatch(/Haforis\s*\(antes TariffOS\)/i);
  });

  it('scopes SENIAT registration claim to VE edition in LandingHero footer and audit column', () => {
    const { container: globalContainer } = render(
      <LandingHero config={GLOBAL_LANDING_CONFIG} />,
    );
    expect(globalContainer.textContent).toContain('suscriba cada dictamen con su credencial.');
    expect(globalContainer.textContent).not.toContain('suscriba cada dictamen bajo su Registro SENIAT.');
    expect(globalContainer.textContent).not.toContain('Registro SENIAT, RIF');

    const { container: veContainer } = render(
      <LandingHero config={VE_LANDING_CONFIG} />,
    );
    expect(veContainer.textContent).toContain('suscriba cada dictamen bajo su Registro SENIAT.');
    expect(veContainer.textContent).toContain('Registro SENIAT, RIF');
  });

  it('reveals a full-width top scroll fade behind the floating header when scrolled', () => {
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    const { container } = render(
      <PublicMarketingShell activeEditionSlug="ve">
        <div>Contenido</div>
      </PublicMarketingShell>,
    );

    const fade = container.querySelector('[data-header-scroll-fade="true"]');
    expect(fade).toBeInTheDocument();
    expect(fade?.className).toContain('opacity-0');

    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 120, writable: true, configurable: true });
      window.dispatchEvent(new Event('scroll'));
    });

    expect(fade?.className).toContain('opacity-100');
  });

  it('renders a mobile navigation menu button exposing section jumps without /scanner links', () => {
    const { container } = render(
      <PublicMarketingShell activeEditionSlug="ve" sectionBasePath="/">
        <div>Contenido</div>
      </PublicMarketingShell>,
    );

    const menuBtn = screen.getByRole('button', { name: /Abrir menú de navegación/i });
    act(() => {
      menuBtn.click();
    });

    expect(container.querySelector('a[href="/scanner"]')).toBeNull();
    expect(screen.queryByRole('link', { name: /Escáner/i })).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Planes' }).some((a) => a.getAttribute('href') === '/#planes')).toBe(true);
  });
});
