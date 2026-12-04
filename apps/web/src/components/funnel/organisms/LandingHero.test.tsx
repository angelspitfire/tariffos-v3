import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LandingHero } from './LandingHero';
import { LiveBatchDemoCard } from '../molecules/LiveBatchDemoCard';
import { HERO_SAMPLE_CASES, matchHeroSampleCase } from '@/lib/funnel/hero-samples';
import { readPendingQuery } from '@/lib/funnel/funnel-storage';

const mockPush = vi.fn<(href: string) => void>();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

describe('LandingHero', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    mockPush.mockReset();
  });

  it('fills sample chip into input, saves pendingQuery, and navigates to /app in offline mode', async () => {
    const user = userEvent.setup();
    render(<LandingHero requiresAuth={false} />);

    await user.click(screen.getAllByRole('button', { name: /Laptop Dell Latitude i7/i })[0]!);
    const input = screen.getByLabelText(/Describe una mercancía/i);
    expect(input).toHaveValue('Laptop Dell Latitude i7 16GB RAM SSD 512GB');

    await user.click(screen.getByRole('button', { name: /Clasificar en workspace|Activar Piloto/i }));

    expect(readPendingQuery()).toBe('Laptop Dell Latitude i7 16GB RAM SSD 512GB');
    expect(mockPush).toHaveBeenCalledWith('/app');
  });

  it('redirects to /onboarding?plan=pilot&cycle=monthly when cloud auth is required and offers guided demo shortcut', async () => {
    const user = userEvent.setup();
    render(<LandingHero requiresAuth />);

    const input = screen.getByLabelText(/Describe una mercancía/i);
    await user.type(input, 'Ecógrafo Doppler portátil');
    expect(
      screen.getByText(/Vista previa de ejemplo/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Activar Piloto' }));

    expect(readPendingQuery()).toBe('Ecógrafo Doppler portátil');
    expect(mockPush).toHaveBeenCalledWith('/onboarding?plan=pilot&cycle=monthly');
    expect(
      screen.getByRole('link', { name: /Solicitar demo guiada con esta mercancía/i }),
    ).toHaveAttribute('href', '#contacto');
  });

  it('renders live A2UI 10-digit VE NCM preview verdicts aligned with Consolidado 2026 (Decreto 4.944 / 5.198)', async () => {
    const user = userEvent.setup();
    const { container } = render(<LandingHero requiresAuth={false} />);

    expect(container.querySelector('[data-lupi-state="idle"]')).not.toBeNull();
    expect(screen.getByText(/Propuesta técnica determinada · Sustento RGI verificado/i)).toBeInTheDocument();
    expect(screen.getByText('8413.70.10.00')).toBeInTheDocument();
    expect(screen.getByText('14%')).toBeInTheDocument();
    expect(screen.getByText('AEC Base')).toBeInTheDocument();
    expect(screen.getByText(/UF: u \(Unidad\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Condición: BK/i)).toBeInTheDocument();
    expect(screen.getByText(/RL 9 · COMEX/i)).toBeInTheDocument();
    expect(screen.getByText(/Decreto 4\.944 \/ 5\.198/i)).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /Laptop Dell Latitude i7/i })[0]!);
    expect(await screen.findByText('8471.30.19.90')).toBeInTheDocument();
    expect(screen.getByText(/Condición: BIT/i)).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /Aceite de oliva 1L/i })[0]!);
    expect(await screen.findByText('1509.20.00.10')).toBeInTheDocument();
    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.getByText(/RL 5, 12, 20/i)).toBeInTheDocument();
  });

  it('displays B2B pilot/agencia microcopy and prominent sample PDF download link without free trial claims', () => {
    render(<LandingHero requiresAuth={false} />);
    expect(
      screen.getByRole('heading', { level: 1, name: /Dictámenes arancelarios listos para firmar/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/250 clasificaciones sin vencimiento/i)).toBeInTheDocument();
    expect(screen.getByText(/100% acreditables al Plan Agencia/i)).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { name: /Dictamen PDF de ejemplo/i })[0],
    ).toHaveAttribute('href', '/samples/dictamen-ejemplo-tariffos.pdf');
  });

  it('matches only exact sample prompts in matchHeroSampleCase and flags keyword-only queries as custom', () => {
    const exact = matchHeroSampleCase(HERO_SAMPLE_CASES[1]!.prompt, 0);
    expect(exact.sample.key).toBe('laptop');
    expect(exact.isCustomQuery).toBe(false);

    const partial = matchHeroSampleCase('Laptop HP Pavilion 15', 0);
    expect(partial.isCustomQuery).toBe(true);
  });

  it('shows 5 de 6 resolved lines on mount in LiveBatchDemoCard while keeping Falta dato on line 4', () => {
    render(<LiveBatchDemoCard />);
    expect(screen.getByText('5 de 6')).toBeInTheDocument();
    expect(screen.getByText('Falta dato')).toBeInTheDocument();
  });
});
