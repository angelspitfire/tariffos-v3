import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ManualPaymentRecord } from '@tariffos/shared-types';
import type { AdminBillingPort } from '@/lib/admin/admin-billing-client';
import { AdminBillingQueue } from './AdminBillingQueue';

function createMemoryAdminBillingPort(): AdminBillingPort {
  let records: ManualPaymentRecord[] = [
    {
      paymentId: 'pay-q-1',
      userId: 'usr-1',
      tenantId: 'ten-demo-2',
      userEmail: 'operaciones@caribe.ve',
      companyName: 'Aduanas del Caribe C.A.',
      planId: 'pro',
      planName: 'Pro',
      billingCycle: 'monthly',
      monthsCovered: 1,
      method: 'zelle',
      amount: 299,
      currency: 'USD',
      referenceCode: 'ZEL-894201',
      paidAt: '2026-12-01T10:00:00Z',
      status: 'pending_verification',
    },
  ];
  return {
    async listPayments() {
      return records;
    },
    async approvePayment(paymentId: string) {
      let updated: ManualPaymentRecord | undefined;
      records = records.map((r) => {
        if (r.paymentId !== paymentId) return r;
        updated = { ...r, status: 'verified', verifiedBy: 'adm-1', verifiedAt: new Date().toISOString() };
        return updated;
      });
      if (!updated) throw new Error('Payment not found');
      return updated;
    },
    async rejectPayment(paymentId: string, reason: string) {
      let updated: ManualPaymentRecord | undefined;
      records = records.map((r) => {
        if (r.paymentId !== paymentId) return r;
        updated = { ...r, status: 'rejected', rejectionReason: reason };
        return updated;
      });
      if (!updated) throw new Error('Payment not found');
      return updated;
    },
  };
}

describe('AdminBillingQueue', () => {
  it('filters tabs and approves a pending payment in 1 click', async () => {
    const user = userEvent.setup();
    render(<AdminBillingQueue billingPort={createMemoryAdminBillingPort()} />);

    await waitFor(() => {
      expect(screen.getByText('ZEL-894201')).toBeInTheDocument();
    });

    const approveButtons = screen.getAllByRole('button', { name: /Aprobar y activar plan/i });
    await user.click(approveButtons[0]);

    await waitFor(() => {
      expect(screen.queryByText('ZEL-894201')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: /Verificados/i }));
    expect(screen.getByText('ZEL-894201')).toBeInTheDocument();
  });

  it('rejects a pending payment with an inline rejection reason', async () => {
    const user = userEvent.setup();
    render(<AdminBillingQueue billingPort={createMemoryAdminBillingPort()} />);

    await waitFor(() => {
      expect(screen.getByText('ZEL-894201')).toBeInTheDocument();
    });

    const rejectButtons = screen.getAllByRole('button', { name: /^Rechazar$/i });
    await user.click(rejectButtons[0]);

    const reasonInput = screen.getByLabelText(/Motivo del rechazo/i);
    await user.type(reasonInput, 'Monto incompleto en estado de cuenta');
    await user.click(screen.getByRole('button', { name: /Confirmar rechazo/i }));

    await waitFor(() => {
      expect(screen.queryByText('ZEL-894201')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: /Rechazados/i }));
    expect(screen.getByText('ZEL-894201')).toBeInTheDocument();
    expect(screen.getByText(/Monto incompleto en estado de cuenta/i)).toBeInTheDocument();
  });
});

describe('AdminBillingQueue quick-wins', () => {
  it('filters payments by search query and omits redundant workspace back link', async () => {
    const user = userEvent.setup();
    render(<AdminBillingQueue billingPort={createMemoryAdminBillingPort()} />);

    await waitFor(() => {
      expect(screen.getByText('ZEL-894201')).toBeInTheDocument();
    });

    expect(screen.queryByRole('link', { name: /Volver al workspace/i })).not.toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Buscar por empresa, correo o referencia/i);
    await user.type(searchInput, 'NO-MATCH');
    expect(screen.queryByText('ZEL-894201')).not.toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'caribe');
    expect(screen.getByText('ZEL-894201')).toBeInTheDocument();
  });
});
