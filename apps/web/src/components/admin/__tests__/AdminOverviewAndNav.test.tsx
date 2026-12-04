import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin',
}));

import { AdminOverviewDashboard } from '../organisms/AdminOverviewDashboard';
import { AdminSidebarNav } from '../molecules/AdminSidebarNav';

const OVERVIEW_PAYLOAD = {
  overview: {
    totalTenants: 10,
    activeTenants: 7,
    trialingTenants: 2,
    canceledTenants: 1,
    pendingPayments: 3,
    pendingPaymentsAmountUsd: 897,
    pendingLeads: 4,
    totalPlans: 3,
    monthlyClassifications: 1200,
    monthlyTokens: 450000,
    nearLimitTenants: 2,
  },
};

describe('AdminOverviewDashboard & AdminSidebarNav', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders clickable KPI tiles pointing to their operational queues', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify(OVERVIEW_PAYLOAD), { status: 200 }),
      ),
    );

    render(<AdminOverviewDashboard />);

    await waitFor(() => {
      expect(screen.getByText('7')).toBeInTheDocument();
    });

    const activeLink = screen.getByRole('link', { name: /Tenants activos/i });
    expect(activeLink.getAttribute('href')).toBe('/admin/tenants?status=ACTIVE');

    const billingLink = screen.getByRole('link', { name: /Pagos por aprobar/i });
    expect(billingLink.getAttribute('href')).toBe('/admin/billing');

    const leadsLink = screen.getByRole('link', { name: /Leads pendientes/i });
    expect(leadsLink.getAttribute('href')).toBe('/admin/leads?status=PENDING');

    const usageLink = screen.getByRole('link', { name: /Tenants >= 80% cuota/i });
    expect(usageLink.getAttribute('href')).toBe('/admin/usage');
  });

  it('groups navigation into Operación and Sistema and shows pending badges', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify(OVERVIEW_PAYLOAD), { status: 200 }),
      ),
    );

    render(<AdminSidebarNav />);

    expect(screen.getByText('Operación')).toBeInTheDocument();
    expect(screen.getByText('Sistema')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByLabelText('3 pagos pendientes')).toBeInTheDocument();
      expect(screen.getByLabelText('4 leads pendientes')).toBeInTheDocument();
    });
  });
});
