import { prisma } from '@tariffos/database';
import type { AdminTenantSummary } from '@tariffos/shared-types';
import { extractPlanFeaturesMeta } from '@/lib/admin/http-helpers';
import { toManualPaymentRecord } from '@/lib/admin/payment-mapper';
import type { AdminStore } from '../types';
import { writeCloudAdminAudit } from './audit-writer';

export function createPrismaTenantQueryHandlers(): Pick<
  AdminStore,
  'listTenants' | 'getTenantDetail' | 'patchTenant'
> {
  return {
    async listTenants({ query, status, planId, countryCode }) {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();

      const dbTenants = await prisma.tenant.findMany({
        where: {
          ...(status ? { billingStatus: status as 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'TRIALING' } : {}),
          ...(planId ? { planId } : {}),
          ...(countryCode ? { countryCode } : {}),
          ...(query
            ? {
                OR: [
                  { name: { contains: query, mode: 'insensitive' } },
                  { ownerEmail: { contains: query, mode: 'insensitive' } },
                  { taxId: { contains: query, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: {
          plan: { select: { name: true, features: true } },
          _count: { select: { memberships: true } },
          usageRecords: { where: { month, year }, select: { count: true, inputTokens: true, outputTokens: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      return dbTenants.map((t): AdminTenantSummary => {
        const usage = t.usageRecords[0];
        const meta = extractPlanFeaturesMeta(t.plan?.features);
        return {
          id: t.id, name: t.name, taxId: t.taxId, ownerName: t.ownerName, ownerEmail: t.ownerEmail,
          countryCode: t.countryCode, planId: t.planId, planName: meta.displayName ?? t.plan?.name ?? 'Sin plan',
          billingStatus: t.billingStatus, billingLimit: t.billingLimit, allowOverage: t.allowOverage,
          memberCount: t._count.memberships, usedThisMonth: usage?.count ?? 0,
          inputTokensThisMonth: usage?.inputTokens ?? 0, outputTokensThisMonth: usage?.outputTokens ?? 0,
          createdAt: t.createdAt.toISOString(),
        };
      });
    },

    async getTenantDetail(id) {
      const row = await prisma.tenant.findUnique({
        where: { id },
        include: {
          plan: true,
          memberships: { orderBy: { createdAt: 'asc' } },
          payments: { orderBy: { createdAt: 'desc' }, take: 20 },
          usageRecords: { orderBy: [{ year: 'desc' }, { month: 'desc' }], take: 6 },
          batchJobs: { orderBy: { createdAt: 'desc' }, take: 10 },
        },
      });
      if (!row) return null;

      const planMeta = extractPlanFeaturesMeta(row.plan?.features);
      return {
        id: row.id, name: row.name, taxId: row.taxId, ownerName: row.ownerName, ownerEmail: row.ownerEmail,
        countryCode: row.countryCode, planId: row.planId, planName: planMeta.displayName ?? row.plan?.name ?? 'Sin plan',
        billingStatus: row.billingStatus, billingLimit: row.billingLimit, allowOverage: row.allowOverage,
        createdAt: row.createdAt.toISOString(),
        members: row.memberships.map((m) => ({
          userId: m.userId, email: m.email ?? '', name: m.name ?? 'Usuario',
          role: m.role, position: m.position ?? undefined,
        })),
        payments: row.payments.map((p) => toManualPaymentRecord({ ...p, tenant: { name: row.name, ownerEmail: row.ownerEmail } })),
        usageHistory: row.usageRecords,
        batchJobs: row.batchJobs.map((j) => ({
          id: j.id, type: j.type, status: j.status, description: j.description, createdAt: j.createdAt.toISOString(),
        })),
      };
    },

    async patchTenant(id, input, actor) {
      const existing = await prisma.tenant.findUnique({ where: { id } });
      if (!existing) return { ok: false, status: 404, error: 'Tenant not found' };

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.tenant.update({
          where: { id },
          data: {
            ...(input.planId ? { planId: input.planId } : {}),
            ...(input.billingLimit !== undefined ? { billingLimit: input.billingLimit } : {}),
            ...(input.billingStatus !== undefined ? { billingStatus: input.billingStatus } : {}),
            ...(input.allowOverage !== undefined ? { allowOverage: input.allowOverage } : {}),
            ...(input.countryCode !== undefined ? { countryCode: input.countryCode } : {}),
          },
        });
        await writeCloudAdminAudit(tx, {
          actor, action: 'tenant.updated', targetType: 'tenant', targetId: id, tenantId: id,
          beforeState: { planId: existing.planId, billingLimit: existing.billingLimit, billingStatus: existing.billingStatus },
          afterState: { planId: row.planId, billingLimit: row.billingLimit, billingStatus: row.billingStatus },
          reason: input.reason,
        });
        return row;
      });
      return { ok: true, data: updated as unknown as Record<string, unknown> };
    },
  };
}
