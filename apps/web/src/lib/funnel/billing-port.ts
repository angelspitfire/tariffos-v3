import type { ManualPaymentRecord } from '@tariffos/shared-types';
import { fetchJsonOrThrow } from '@/lib/http/fetch-json';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import {
  buildLocalPaymentRecord,
  readStoredBillingState,
  readStoredPayments,
  writeStoredBillingState,
  writeStoredPayments,
  type SubmitManualPaymentPayload,
} from './billing-local-store';

export {
  MANUAL_PAYMENT_METHOD_OPTIONS,
  type MockWorkspaceBillingState,
  type PendingActivationSummary,
} from './billing-mock-state';
export type { SubmitManualPaymentPayload } from './billing-local-store';

export interface IBillingActivationPort {
  listPayments(): Promise<ManualPaymentRecord[]>;
  submitPayment(payload: SubmitManualPaymentPayload): Promise<ManualPaymentRecord>;
}

export function createBillingActivationAdapter(options?: {
  cloudMode?: boolean;
}): IBillingActivationPort {
  const cloudMode = options?.cloudMode ?? isCloudModeEnabled();

  return {
    async listPayments(): Promise<ManualPaymentRecord[]> {
      if (cloudMode) {
        const data = await fetchJsonOrThrow<{ payments?: ManualPaymentRecord[] }>(
          '/api/billing/payments',
          { method: 'GET' },
          { requireNonEmptyBody: true },
        );
        return Array.isArray(data.payments) ? data.payments : [];
      }
      return readStoredPayments();
    },

    async submitPayment(payload: SubmitManualPaymentPayload): Promise<ManualPaymentRecord> {
      if (cloudMode) {
        const data = await fetchJsonOrThrow<{ payment?: ManualPaymentRecord }>(
          '/api/billing/payments',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
          { requireNonEmptyBody: true },
        );
        if (!data.payment) {
          throw new Error('El servidor no devolvió el comprobante creado.');
        }
        return data.payment;
      }

      const finalRecord = buildLocalPaymentRecord(payload);
      writeStoredPayments([finalRecord, ...readStoredPayments()]);
      writeStoredBillingState({
        ...readStoredBillingState(),
        status: 'pending_verification',
        rejectionReason: undefined,
        pendingActivation: {
          paymentId: finalRecord.paymentId,
          planId: finalRecord.planId,
          planName: finalRecord.planName,
          billingCycle: finalRecord.billingCycle,
          amount: finalRecord.amount,
          currency: finalRecord.currency,
          referenceCode: finalRecord.referenceCode,
          paidAt: finalRecord.paidAt,
        },
      });
      return finalRecord;
    },
  };
}
