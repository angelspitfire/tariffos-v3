import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAdminBillingClient } from './admin-billing-client';

describe('admin-billing-client', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lists, approves, and rejects payments via /api/admin/billing/payments without reading localStorage', async () => {
    const mockPayment = {
      paymentId: 'pay-adm-1',
      userId: 'usr-1',
      tenantId: 'ten-1',
      userEmail: 'ops@agencia.ve',
      companyName: 'Agencia Demo',
      planId: 'pro',
      planName: 'Pro',
      billingCycle: 'monthly',
      monthsCovered: 1,
      method: 'zelle',
      amount: 299,
      currency: 'USD',
      referenceCode: 'OFFLINE-ADM-1',
      paidAt: '2026-12-02',
      status: 'pending_verification',
    };

    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        return new Response(JSON.stringify({ mode: 'offline', payments: [mockPayment] }), { status: 200 });
      }
      const body = JSON.parse(String(init?.body ?? '{}')) as { action?: string; rejectionReason?: string };
      return new Response(
        JSON.stringify({
          mode: 'offline',
          payment: {
            ...mockPayment,
            status: body.action === 'verify' ? 'verified' : 'rejected',
            rejectionReason: body.rejectionReason,
          },
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = createAdminBillingClient();
    const list = await client.listPayments();
    expect(list).toHaveLength(1);
    expect(list[0]?.paymentId).toBe('pay-adm-1');

    const approved = await client.approvePayment('pay-adm-1');
    expect(approved.status).toBe('verified');

    const rejected = await client.rejectPayment('pay-adm-1', 'Sin fondos');
    expect(rejected.status).toBe('rejected');
    expect(rejected.rejectionReason).toBe('Sin fondos');

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/admin/billing/payments');
    expect(window.localStorage.length).toBe(0);
  });

  it('surfaces HTTP errors cleanly on list/approve/reject', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ error: 'Server error' }), { status: 500 })),
      ),
    );
    const client = createAdminBillingClient();

    await expect(client.listPayments()).rejects.toThrow(/Server error/);
    await expect(client.approvePayment('pay-1')).rejects.toThrow(/Server error/);
    await expect(client.rejectPayment('pay-1', 'Inválido')).rejects.toThrow(/Server error/);
  });
});
