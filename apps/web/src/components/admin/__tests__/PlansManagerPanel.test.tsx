import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlansManagerPanel } from '../organisms/PlansManagerPanel';

describe('PlansManagerPanel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders plans and creates a new custom plan via modal', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            plans: [
              {
                id: 'pro',
                name: 'pro',
                displayName: 'Pro',
                description: 'Para agencias',
                basePrice: 299,
                annualPriceUsd: 2990,
                annualOnly: false,
                classificationLimit: 400,
                maxTokens: 4000000,
                maxUsers: 3,
                overagePrice: 0,
                allowOverage: false,
                isPublic: true,
                isArchived: false,
                features: [],
                tenantCount: 2,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            plan: {
              id: 'vip',
              name: 'vip',
              displayName: 'VIP Aduanas',
              description: null,
              basePrice: 600,
              annualPriceUsd: 6000,
              annualOnly: false,
              classificationLimit: 2000,
              maxTokens: 1000000,
              maxUsers: 10,
              overagePrice: 0,
              allowOverage: false,
              isPublic: false,
              isArchived: false,
              features: [],
              tenantCount: 0,
            },
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ plans: [] }), { status: 200 }));

    vi.stubGlobal('fetch', fetchMock);

    render(<PlansManagerPanel />);

    await waitFor(() => {
      expect(screen.getByText('Pro')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Crear plan/i }));
    await user.type(screen.getByPlaceholderText(/broker-vip/i), 'vip');
    await user.type(screen.getByPlaceholderText(/Broker VIP/i), 'VIP Aduanas');
    await user.click(screen.getAllByRole('button', { name: /^Crear plan$/i })[1]);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/plans',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('requires inline confirmation before archiving and separates active vs archived tabs', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            plans: [
              {
                id: 'trial',
                name: 'trial',
                displayName: 'Prueba Gratis',
                description: '10 clasif.',
                basePrice: 0,
                annualPriceUsd: 0,
                annualOnly: false,
                classificationLimit: 10,
                maxTokens: 100000,
                maxUsers: 1,
                overagePrice: 0,
                allowOverage: false,
                isPublic: true,
                isArchived: false,
                maxTrialSeats: 20,
                features: ['10 clasificaciones'],
                tenantCount: 5,
              },
              {
                id: 'legacy',
                name: 'legacy',
                displayName: 'Plan Viejo',
                description: null,
                basePrice: 99,
                annualPriceUsd: 990,
                annualOnly: false,
                classificationLimit: 100,
                maxTokens: 100000,
                maxUsers: 2,
                overagePrice: 0,
                allowOverage: false,
                isPublic: false,
                isArchived: true,
                maxTrialSeats: null,
                features: [],
                tenantCount: 0,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ plan: { id: 'trial', isArchived: true } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ plans: [] }), { status: 200 }));

    vi.stubGlobal('fetch', fetchMock);

    render(<PlansManagerPanel />);

    await waitFor(() => {
      expect(screen.getByText('Prueba Gratis')).toBeInTheDocument();
    });
    expect(screen.getByText(/5\/20 cupos/i)).toBeInTheDocument();
    expect(screen.queryByText('Plan Viejo')).not.toBeInTheDocument();

    // First click asks for confirmation without calling PATCH yet
    await user.click(screen.getByRole('button', { name: /Archivar/i }));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Confirmar/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/plans/trial',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ isArchived: true }),
        }),
      );
    });
  });
});
