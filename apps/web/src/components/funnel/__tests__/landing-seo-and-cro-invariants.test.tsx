import { createRef } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  GLOBAL_LANDING_CONFIG,
  VE_LANDING_CONFIG,
} from '@/lib/funnel/country-landings';
import { BrandMark } from '../atoms/BrandMark';
import { ScrollRevealStatement } from '../atoms/ScrollRevealStatement';
import { LandingNeuralGraphSvg } from '../molecules/LandingNeuralGraphSvg';
import { LandingFaqFooter } from '../organisms/LandingFaqFooter';
import { PublicMarketingShell } from '../organisms/PublicMarketingShell';

describe('Landing SEO DOM spacing and CRO invariants', () => {
  it('preserves real DOM whitespace between words in ScrollRevealStatement', () => {
    const statement = 'Un solo espacio de trabajo conectado a toda tu operación aduanera';
    const { container } = render(<ScrollRevealStatement text={statement} />);
    expect(container.textContent?.trim()).toBe(statement);
  });

  it('separates Haforis wordmark and badge text with whitespace in BrandMark', () => {
    const { container } = render(<BrandMark showBadge badgeText="RGI 1 a 6, VE-SENIAT" />);
    expect(container.textContent).not.toContain('HaforisRGI');
    expect(container.textContent).toContain('Haforis RGI 1 a 6, VE-SENIAT');
  });

  it('does not concatenate responsive login labels in PublicMarketingShell', () => {
    const { container } = render(
      <PublicMarketingShell activeEditionSlug="ve">
        <div>Contenido</div>
      </PublicMarketingShell>,
    );
    expect(container.textContent).not.toContain('EntrarIniciar');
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
});
