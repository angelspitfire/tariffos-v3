import type { ManualPaymentRecord } from '@tariffos/shared-types';
import { adminFetchJson } from './admin-fetch';

export interface AdminBillingPort {
  listPayments(): Promise<ManualPaymentRecord[]>;
  approvePayment(paymentId: string): Promise<ManualPaymentRecord>;
  rejectPayment(paymentId: string, reason: string): Promise<ManualPaymentRecord>;
}

const ADMIN_PAYMENTS_ENDPOINT = '/api/admin/billing/payments';

/** Admin-only billing client routed exclusively through /api/admin/billing/payments (offline & cloud). */
export function createAdminBillingClient(): AdminBillingPort {
  return {
    async listPayments(): Promise<ManualPaymentRecord[]> {
      const data = await adminFetchJson<{ payments?: ManualPaymentRecord[] }>(
        ADMIN_PAYMENTS_ENDPOINT,
        { method: 'GET' },
      );
      return Array.isArray(data.payments) ? data.payments : [];
    },

    async approvePayment(paymentId: string): Promise<ManualPaymentRecord> {
      const data = await adminFetchJson<{ payment?: ManualPaymentRecord }>(
        ADMIN_PAYMENTS_ENDPOINT,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paymentId, action: 'verify' }),
        },
      );
      if (!data.payment) throw new Error('El servidor no devolvió el pago aprobado.');
      return data.payment;
    },

    async rejectPayment(paymentId: string, reason: string): Promise<ManualPaymentRecord> {
      const cleanReason = reason.trim() || 'Referencia no localizada en estado de cuenta.';
      const data = await adminFetchJson<{ payment?: ManualPaymentRecord }>(
        ADMIN_PAYMENTS_ENDPOINT,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paymentId, action: 'reject', rejectionReason: cleanReason }),
        },
      );
      if (!data.payment) throw new Error('El servidor no devolvió el pago rechazado.');
      return data.payment;
    },
  };
}
