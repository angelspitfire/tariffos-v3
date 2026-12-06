import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ONBOARDING_TRIAL_PLAN, SAAS_PLANS } from '@tariffos/shared-types';
import { PricingSection } from './PricingSection';

const mockPush = vi.fn<(href: string) => void>();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

describe('PricingSection', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockPush.mockReset();
  });

  it('renders the 3 B2B tiers as 3 aligned cards in strict ladder order: Piloto Operativo -> Agencia -> Enterprise', () => {
    render(<PricingSection plans={SAAS_PLANS} />);

    const cardHeadings = screen
      .getAllByRole('heading', { level: 3 })
      .map((el) => el.textContent);
    expect(cardHeadings).toEqual(['Piloto Operativo', 'Agencia', 'Enterprise']);

    expect(screen.getByText('$150')).toBeInTheDocument();
    expect(screen.getAllByText(/pago único/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/100% acreditable/i).length).toBeGreaterThanOrEqual(1);

    expect(screen.getByText('$300')).toBeInTheDocument();
    expect(screen.getByText(/Más popular/i)).toBeInTheDocument();
    expect(screen.getByText(/1,000 clasif\./i)).toBeInTheDocument();

    expect(screen.getByText('A medida')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Contactar/i })).toBeInTheDocument();
  });

  it('routes Piloto Operativo CTA to /onboarding?plan=pilot&cycle=monthly', async () => {
    const user = userEvent.setup();
    render(<PricingSection plans={SAAS_PLANS} />);

    await user.click(screen.getByRole('button', { name: /Activar Piloto Operativo/i }));

    expect(mockPush).toHaveBeenCalledWith('/onboarding?plan=pilot&cycle=monthly');
  });

  it('routes Enterprise custom pricing CTA to #contacto on the current landing without storing a paid plan', async () => {
    const user = userEvent.setup();
    render(<PricingSection plans={SAAS_PLANS} />);

    await user.click(screen.getByRole('button', { name: /Contactar/i }));

    expect(mockPush).toHaveBeenCalledWith('#contacto');
  });

  it('toggles Agencia plan to annual ($3,000/año) while keeping monthly equivalent ($250/mes) and 1,000 quota visible', async () => {
    const user = userEvent.setup();
    render(<PricingSection plans={SAAS_PLANS} />);

    await user.click(screen.getByRole('button', { name: /Anual/i }));

    expect(screen.getByText('$3,000')).toBeInTheDocument();
    expect(screen.getByText(/Equiv\. \$250\/mes/i)).toBeInTheDocument();
    expect(screen.getByText(/1,000 clasif\./i)).toBeInTheDocument();
  });

  it('displays 100% creditable pilot without expiry contradiction, ROI anchor, and <24h activation without manual billing friction', () => {
    render(<PricingSection plans={SAAS_PLANS} />);
    expect(screen.getAllByText(/100% acreditable/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/sin fecha de vencimiento/i)).toBeInTheDocument();
    expect(screen.getByText(/El costo real de una discrepancia/i)).toBeInTheDocument();
    expect(screen.getByText(/Activación verificada en menos de 24 horas hábiles/i)).toBeInTheDocument();
    expect(screen.queryByText(/facturación manual asistida/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/patente/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Trial gratuito/i)).not.toBeInTheDocument();
    expect(screen.queryByText('$49')).not.toBeInTheDocument();
  });

  it('renders published trial plan as a PlanCard inside the pricing grid alongside commercial plans', async () => {
    const user = userEvent.setup();
    render(
      <PricingSection
        plans={[{ ...ONBOARDING_TRIAL_PLAN, remainingTrialSeats: 12 }, ...SAAS_PLANS]}
      />,
    );

    const cardHeadings = screen
      .getAllByRole('heading', { level: 3 })
      .map((el) => el.textContent);
    expect(cardHeadings).toEqual(['Prueba Gratis', 'Piloto Operativo', 'Agencia', 'Enterprise']);
    expect(screen.getByText(/Quedan 12 cupos/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Empezar con Prueba Gratis/i }));
    expect(mockPush).toHaveBeenCalledWith('/onboarding?plan=trial&cycle=monthly');
  });

  it('keeps self-service annualOnly plans in the grid rather than routing them through CorporatePlanBanner', async () => {
    const user = userEvent.setup();
    const annualOnlyPlan = {
      ...SAAS_PLANS[1],
      planId: 'anual-pro',
      name: 'Agencia Anual',
      monthlyPriceUsd: 0,
      annualPriceUsd: 2400,
      annualOnly: true,
      sortOrder: 3,
    };
    const plansWithFive = [
      { ...ONBOARDING_TRIAL_PLAN, remainingTrialSeats: 5 },
      SAAS_PLANS[0],
      SAAS_PLANS[1],
      annualOnlyPlan,
      SAAS_PLANS[2],
    ];

    render(<PricingSection plans={plansWithFive} />);

    expect(screen.getByText('Agencia Anual')).toBeInTheDocument();
    expect(screen.getByText('$2,400')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Contactar/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Elegir Agencia Anual/i }));
    expect(mockPush).toHaveBeenCalledWith('/onboarding?plan=anual-pro&cycle=annual');
  });

  it('scrolls and highlights the recommended card when applying recommendation, and scopes Enterprise recommender link to #contacto', async () => {
    const user = userEvent.setup();
    const { container } = render(<PricingSection plans={SAAS_PLANS} />);

    const agenciaCard = container.querySelector('#plan-card-agencia') as HTMLElement | null;
    expect(agenciaCard).not.toBeNull();
    const scrollIntoViewMock = vi.fn();
    if (agenciaCard) {
      agenciaCard.scrollIntoView = scrollIntoViewMock;
    }

    await user.click(screen.getByRole('button', { name: /Recomendar plan/i }));
    await user.click(screen.getByRole('button', { name: /Carga por lotes/i }));
    await user.click(screen.getByRole('button', { name: /Aplicar plan Agencia/i }));

    expect(scrollIntoViewMock).toHaveBeenCalledTimes(1);
    expect(agenciaCard?.textContent).toContain('Recomendado');

    const intentEvents: unknown[] = [];
    const onIntent = (e: Event) => intentEvents.push((e as CustomEvent).detail);
    window.addEventListener('tariffos:select-lead-intent', onIntent);
    try {
      await user.click(screen.getByRole('button', { name: '1,000+' }));
      await user.click(screen.getByRole('button', { name: '10+ usuarios' }));
      const enterpriseLink = screen.getByRole('link', { name: /Solicitar cotización Enterprise/i });
      expect(enterpriseLink).toHaveAttribute('href', '#contacto');
      await user.click(enterpriseLink);
      expect(intentEvents).toContain('enterprise');
    } finally {
      window.removeEventListener('tariffos:select-lead-intent', onIntent);
    }
  });
});
