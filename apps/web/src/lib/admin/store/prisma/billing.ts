import { prisma } from '@tariffos/database';
import { toManualPaymentRecord } from '@/lib/admin/payment-mapper';
import { PAYMENT_RECEIPTS_BUCKET } from '@/lib/funnel/receipt-upload';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { AdminStore } from '../types';
import { writeCloudAdminAudit } from './audit-writer';

const SIGNED_READ_TTL_SECONDS = 3600;

function getMonthBounds(now = new Date()): { startDate: Date; endDate: Date } {
  const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const endDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59));
  return { startDate, endDate };
}

export function createPrismaBillingHandlers(): Pick<
  AdminStore,
  'listPayments' | 'recordManualPayment' | 'verifyPayment' | 'getReceiptSignedUrl'
> {
  return {
    async listPayments(statusFilter) {
      const dbStatus =
        statusFilter === 'verified' ? 'CONFIRMED'
          : statusFilter === 'rejected' ? 'REJECTED'
            : statusFilter === 'pending_verification' ? 'PENDING'
              : undefined;
      const rows = await prisma.payment.findMany({
        where: dbStatus ? { status: dbStatus } : undefined,
        include: { tenant: { select: { name: true, ownerEmail: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows.map(toManualPaymentRecord);
    },

    async recordManualPayment(input, actor) {
      const { startDate, endDate } = getMonthBounds();
      const created = await prisma.$transaction(async (tx) => {
        const plan =
          (await tx.plan.findUnique({ where: { id: input.planId } })) ??
          (await tx.plan.findUnique({ where: { name: input.planId } }));
        const paymentRow = await tx.payment.create({
          data: {
            tenantId: input.tenantId, planId: plan?.id ?? input.planId,
            billingCycle: input.billingCycle, amount: input.amount, currency: input.currency,
            method: input.method, referenceCode: input.referenceCode, notes: input.notes,
            status: input.autoApprove ? 'CONFIRMED' : 'PENDING',
            verifiedBy: input.autoApprove ? actor.userId : null,
            verifiedAt: input.autoApprove ? new Date() : null,
          },
        });
        if (input.autoApprove) {
          await tx.tenant.update({
            where: { id: input.tenantId },
            data: {
              billingStatus: 'ACTIVE', planId: plan?.id ?? input.planId,
              ...(plan ? { billingLimit: plan.classificationLimit, allowOverage: plan.allowOverage } : {}),
            },
          });
          await tx.billingPeriod.upsert({
            where: { tenantId_startDate_endDate: { tenantId: input.tenantId, startDate, endDate } },
            update: { baseFee: input.amount, totalAmount: input.amount, status: 'OPEN' },
            create: { tenantId: input.tenantId, startDate, endDate, status: 'OPEN', baseFee: input.amount, totalAmount: input.amount },
          });
        }
        await writeCloudAdminAudit(tx, {
          actor, action: input.autoApprove ? 'payment.recorded_and_verified' : 'payment.recorded',
          targetType: 'payment', targetId: paymentRow.id, tenantId: input.tenantId,
          afterState: { amount: input.amount, planId: paymentRow.planId, referenceCode: input.referenceCode },
          reason: input.notes ?? 'Pago registrado manualmente desde consola admin',
        });
        return paymentRow;
      });
      return { ok: true, data: toManualPaymentRecord(created) };
    },

    async verifyPayment(input, actor) {
      const isVerify = input.action === 'verify';
      const { startDate, endDate } = getMonthBounds();
      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.payment.update({
          where: { id: input.paymentId },
          data: {
            status: isVerify ? 'CONFIRMED' : 'REJECTED',
            verifiedBy: actor.userId,
            verifiedAt: new Date(),
            rejectionReason: isVerify ? null : (input.rejectionReason ?? 'Comprobante rechazado'),
          },
        });
        if (isVerify) {
          const plan = row.planId
            ? ((await tx.plan.findUnique({ where: { id: row.planId } })) ??
              (await tx.plan.findUnique({ where: { name: row.planId } })))
            : null;
          await tx.tenant.update({
            where: { id: row.tenantId },
            data: {
              billingStatus: 'ACTIVE', planId: plan?.id ?? row.planId ?? undefined,
              ...(plan ? { billingLimit: plan.classificationLimit, allowOverage: plan.allowOverage } : {}),
            },
          });
          await tx.billingPeriod.upsert({
            where: { tenantId_startDate_endDate: { tenantId: row.tenantId, startDate, endDate } },
            update: { baseFee: row.amount ?? 0, totalAmount: row.amount ?? 0, status: 'OPEN' },
            create: { tenantId: row.tenantId, startDate, endDate, status: 'OPEN', baseFee: row.amount ?? 0, totalAmount: row.amount ?? 0 },
          });
        }
        await writeCloudAdminAudit(tx, {
          actor, action: isVerify ? 'payment.verified' : 'payment.rejected',
          targetType: 'payment', targetId: row.id, tenantId: row.tenantId,
          afterState: { status: row.status, planId: row.planId },
          reason: isVerify ? 'Pago verificado y plan activado' : (row.rejectionReason ?? 'Rechazado'),
        });
        return row;
      });
      return { ok: true, data: toManualPaymentRecord(updated) };
    },

    async getReceiptSignedUrl(key) {
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase.storage
        .from(PAYMENT_RECEIPTS_BUCKET)
        .createSignedUrl(key, SIGNED_READ_TTL_SECONDS);
      if (error || !data?.signedUrl) {
        return { ok: false, status: 500, error: error?.message ?? 'No se pudo generar el enlace del comprobante.' };
      }
      return { ok: true, data: data.signedUrl };
    },
  };
}
