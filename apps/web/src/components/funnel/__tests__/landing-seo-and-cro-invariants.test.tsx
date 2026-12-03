import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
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
import { ScrollRevealStatement } from '../atoms/ScrollRevealStatement';
import { LandingNeuralGraphSvg } from '../molecules/LandingNeuralGraphSvg';
import { LandingFaqFooter } from '../organisms/LandingFaqFooter';
import { LandingHero } from '../organisms/LandingHero';
import { PublicMarketingShell } from '../organisms/PublicMarketingShell';

describe('Landing SEO DOM spacing and CRO invariants', () => {
  it('preserves real DOM whitespace between words in ScrollRevealStatement', () => {
    const statement = 'Un solo espacio de trabajo conectado a toda tu operación aduanera';
    const { container } = render(<ScrollRevealStatement text={statement} />);
    expect(container.textContent?.trim()).toBe(statement);
  });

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

  it('separates multi-line SVG tspan labels with whitespace in LandingNeuralGraphSvg', () => {
    const { container } = render(
      <LandingNeuralGraphSvg
        pathRef={createRef()}
        trailRef={createRef()}
        glowRef={createRef()}
        dotRef={createRef()}
        activeStageIndex={0}
        onJumpToStage={() => {}}
      />,
    );
    const text = container.textContent ?? '';
    expect(text).not.toContain('INGESTAFACTURA');
    expect(text).not.toContain('FILTRACAPÍTULOS');
    expect(text).not.toContain('APLICARGI');
    expect(text).not.toContain('EMITENCM');
    expect(text).toContain('INGESTA FACTURA');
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

  it('scopes SENIAT registration claim to VE edition in LandingHero footer', () => {
    const { container: globalContainer } = render(
      <LandingHero config={GLOBAL_LANDING_CONFIG} />,
    );
    expect(globalContainer.textContent).toContain('suscriba cada dictamen con su credencial.');
    expect(globalContainer.textContent).not.toContain('suscriba cada dictamen bajo su Registro SENIAT.');

    const { container: veContainer } = render(
      <LandingHero config={VE_LANDING_CONFIG} />,
    );
    expect(veContainer.textContent).toContain('suscriba cada dictamen bajo su Registro SENIAT.');
  });
});
