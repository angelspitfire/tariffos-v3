import type { ManualPaymentRecord } from '@tariffos/shared-types';
import { appendOfflineAudit, findOfflinePlan, getOfflineAdminState } from '@/lib/admin/offline-store';
import { resolveAdminPlanName } from '@/lib/admin/payment-mapper';
import type { AdminStore } from '../types';

export function createInMemoryBillingHandlers(): Pick<
  AdminStore,
  'listPayments' | 'recordManualPayment' | 'verifyPayment' | 'getReceiptSignedUrl'
> {
  return {
    async listPayments(statusFilter) {
      const all = getOfflineAdminState().payments;
      return statusFilter ? all.filter((p) => p.status === statusFilter) : [...all];
    },

    async recordManualPayment(input, actor) {
      const state = getOfflineAdminState();
      const tenant = state.tenants.find((t) => t.id === input.tenantId);
      if (!tenant) return { ok: false, status: 404, error: 'Tenant not found' };
      const plan = findOfflinePlan(input.planId);
      const now = new Date().toISOString();

      const payment: ManualPaymentRecord = {
        paymentId: `pay-${Date.now()}`,
        userId: actor.userId,
        tenantId: tenant.id,
        userEmail: tenant.ownerEmail ?? 'cliente@tariffos.app',
        companyName: tenant.name,
        planId: plan?.id ?? input.planId,
        planName: plan?.displayName ?? resolveAdminPlanName(input.planId),
        billingCycle: input.billingCycle,
        monthsCovered: input.billingCycle === 'annual' ? 12 : 1,
        amount: input.amount,
        currency: input.currency,
        method: input.method,
        referenceCode: input.referenceCode,
        paidAt: now,
        status: input.autoApprove ? 'verified' : 'pending_verification',
        notes: input.notes,
        verifiedBy: input.autoApprove ? actor.userId : undefined,
        verifiedAt: input.autoApprove ? now : undefined,
      };
      state.payments.unshift(payment);
      if (input.autoApprove) {
        tenant.billingStatus = 'ACTIVE';
        tenant.planId = payment.planId;
        if (plan) {
          tenant.billingLimit = plan.classificationLimit;
          tenant.allowOverage = plan.allowOverage;
        }
      }
      appendOfflineAudit({
        actorUserId: actor.userId,
        actorEmail: actor.userEmail,
        actorRole: actor.role,
        action: input.autoApprove ? 'payment.recorded_and_verified' : 'payment.recorded',
        targetType: 'payment',
        targetId: payment.paymentId,
        tenantId: tenant.id,
        reason: input.notes ?? `Pago registrado (${input.referenceCode})`,
        beforeState: null,
        afterState: payment,
      });
      return { ok: true, data: payment };
    },

    async verifyPayment(input, actor) {
      const isVerify = input.action === 'verify';
      const state = getOfflineAdminState();
      const index = state.payments.findIndex((p) => p.paymentId === input.paymentId);
      if (index === -1) return { ok: false, status: 404, error: 'Payment not found' };

      const prev = state.payments[index];
      const updated: ManualPaymentRecord = {
        ...prev,
        status: isVerify ? 'verified' : 'rejected',
        verifiedBy: actor.userId,
        verifiedAt: new Date().toISOString(),
        rejectionReason: isVerify ? undefined : (input.rejectionReason ?? 'Comprobante rechazado'),
      };
      state.payments[index] = updated;
      if (isVerify) {
        const tenant = state.tenants.find((t) => t.id === updated.tenantId);
        const plan = findOfflinePlan(updated.planId);
        if (tenant) {
          tenant.billingStatus = 'ACTIVE';
          tenant.planId = plan?.id ?? updated.planId;
          if (plan) {
            tenant.billingLimit = plan.classificationLimit;
            tenant.allowOverage = plan.allowOverage;
          }
        }
      }
      appendOfflineAudit({
        actorUserId: actor.userId,
        actorEmail: actor.userEmail,
        actorRole: actor.role,
        action: isVerify ? 'payment.verified' : 'payment.rejected',
        targetType: 'payment',
        targetId: updated.paymentId,
        tenantId: updated.tenantId,
        reason: isVerify ? 'Pago verificado y plan activado' : (updated.rejectionReason ?? null),
        beforeState: { status: prev.status },
        afterState: { status: updated.status, planId: updated.planId },
      });
      return { ok: true, data: updated };
    },

    async getReceiptSignedUrl() {
      return { ok: false, status: 400, error: 'Solo disponible en modo Cloud.' };
    },
  };
}
