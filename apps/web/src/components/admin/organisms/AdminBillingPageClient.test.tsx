import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn<() => Promise<unknown>>(),
}));

vi.mock('@/lib/admin/http-helpers', async (importOriginal) => {
  const orig = await importOriginal<typeof import('@/lib/admin/http-helpers')>();
  return { ...orig, requireAdmin: mocks.requireAdmin };
});

vi.mock('@tariffos/database', () => ({
  prisma: {},
  recordAdminAudit: vi.fn<() => Promise<void>>(),
}));

import { GET as getPayments, PATCH as patchPayment, POST as postPayment } from '@/app/api/admin/billing/payments/route';
import { getOfflineAdminState, resetOfflineAdminState } from '@/lib/admin/offline-store';
import { AdminBillingPageClient } from './AdminBillingPageClient';

describe('AdminBillingPageClient (offline store alignment)', () => {
  const originalCloud = process.env.NEXT_PUBLIC_CLOUD_MODE;
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_CLOUD_MODE = 'false';
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetOfflineAdminState();

    mocks.requireAdmin.mockResolvedValue({
      ok: true,
      context: { userId: 'adm-1', userEmail: 'adm@tariffos.app', role: 'ops_billing' },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? 'GET';
        if (url === '/api/admin/tenants') {
          return new Response(JSON.stringify({ tenants: getOfflineAdminState().tenants }), { status: 200 });
        }
        if (url === '/api/admin/plans') {
          return new Response(JSON.stringify({ plans: getOfflineAdminState().plans }), { status: 200 });
        }
        if (url.startsWith('/api/admin/billing/payments')) {
          const req = new Request(`http://localhost${url}`, init);
          if (method === 'GET') return getPayments(req);
          if (method === 'POST') return postPayment(req);
          if (method === 'PATCH') return patchPayment(req);
        }
        return new Response(JSON.stringify({ error: `Unhandled ${method} ${url}` }), { status: 404 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    resetOfflineAdminState();
    if (originalCloud === undefined) delete process.env.NEXT_PUBLIC_CLOUD_MODE;
    else process.env.NEXT_PUBLIC_CLOUD_MODE = originalCloud;
    if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
  });

  it('shows manually recorded offline payment immediately in AdminBillingQueue and approves it against the same offline store', async () => {
    const user = userEvent.setup();
    render(<AdminBillingPageClient />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Registrar pago manual/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Registrar pago manual/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/Referencia/i)).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Referencia/i), 'OFFLINE-ADMIN-999');
    await user.click(screen.getByLabelText(/Aprobar y activar plan inmediatamente/i));
    await user.click(screen.getByRole('button', { name: /^Registrar pago$/i }));

    await waitFor(() => {
      expect(screen.getByText('OFFLINE-ADMIN-999')).toBeInTheDocument();
    });

    const approveButtons = screen.getAllByRole('button', { name: /Aprobar y activar plan/i });
    await user.click(approveButtons[0]);

    await waitFor(() => {
      const persisted = getOfflineAdminState().payments.find((p) => p.referenceCode === 'OFFLINE-ADMIN-999');
      expect(persisted?.status).toBe('verified');
    });
  });
});
