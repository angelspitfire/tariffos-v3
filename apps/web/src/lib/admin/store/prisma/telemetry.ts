import { prisma } from '@tariffos/database';
import type { AdminUsageRow, PlatformAdminAccountRole, PlatformAdminRecord } from '@tariffos/shared-types';
import {
  aggregateDecisionStats,
  aggregateModelStats,
  mapArtifactToDetail,
  mapArtifactToSummary,
} from '@/lib/admin/ai-quality-mapper';
import { extractPlanFeaturesMeta } from '@/lib/admin/http-helpers';
import {
  computeAvgTokensPerClassification,
  estimateTokenCostUsd,
  getActiveLlmRuntimeConfig,
  normalizePlatformRole,
} from '@tariffos/runtime';
import type { AdminStore } from '../types';
import { readCloudEmailProviderStatus } from './audit-writer';

function toAccountRole(raw: string): PlatformAdminAccountRole {
  const role = normalizePlatformRole(raw);
  return role === 'user' ? 'support' : role;
}

export function createPrismaTelemetryHandlers(): Pick<
  AdminStore,
  'getOverview' | 'getUsage' | 'listPlatformAdmins' | 'listAiQuality' | 'getAiQualityDetail'
> {
  return {
    async getOverview(now = new Date()) {
      const month = now.getMonth() + 1;
      const year = now.getFullYear();
      const [tenants, pendingPaymentsAgg, pendingLeads, totalLeads, totalPlans, usageRows] = await Promise.all([
        prisma.tenant.findMany({ select: { id: true, billingStatus: true, billingLimit: true } }),
        prisma.payment.aggregate({ where: { status: 'PENDING' }, _count: { _all: true }, _sum: { amount: true } }),
        prisma.waitlistLead.count({ where: { status: 'PENDING' } }),
        prisma.waitlistLead.count(),
        prisma.plan.count(),
        prisma.usageRecord.findMany({
          where: { month, year },
          select: { tenantId: true, count: true, inputTokens: true, outputTokens: true },
        }),
      ]);
      const usageByTenant = new Map(usageRows.map((u) => [u.tenantId, u.count]));
      return {
        totalTenants: tenants.length,
        activeTenants: tenants.filter((t) => t.billingStatus === 'ACTIVE').length,
        trialingTenants: tenants.filter((t) => t.billingStatus === 'TRIALING').length,
        canceledTenants: tenants.filter((t) => t.billingStatus === 'CANCELED').length,
        pendingPayments: pendingPaymentsAgg._count._all,
        pendingPaymentsAmountUsd: pendingPaymentsAgg._sum.amount ?? 0,
        pendingLeads,
        totalLeads,
        totalPlans,
        monthlyClassifications: usageRows.reduce((acc, u) => acc + u.count, 0),
        monthlyTokens: usageRows.reduce((acc, u) => acc + u.inputTokens + u.outputTokens, 0),
        nearLimitTenants: tenants.filter((t) => t.billingLimit > 0 && (usageByTenant.get(t.id) ?? 0) / t.billingLimit >= 0.8).length,
      };
    },

    async getUsage(month, year) {
      const runtimeConfig = await getActiveLlmRuntimeConfig().catch(() => null);
      const activeModelId = runtimeConfig?.model ?? null;
      const tenants = await prisma.tenant.findMany({
        include: {
          plan: { select: { name: true, classificationLimit: true, features: true } },
          usageRecords: { where: { month, year } },
          batchJobs: { where: { status: { in: ['PENDING', 'PROCESSING', 'FAILED'] } }, select: { status: true } },
        },
      });
      return tenants.map((t): AdminUsageRow => {
        const usage = t.usageRecords[0];
        const used = usage?.count ?? 0;
        const meta = extractPlanFeaturesMeta(t.plan?.features);
        const isUnlimited = meta.unlimited || t.plan?.name === 'tariffos_internal';
        const limit = t.billingLimit > 0 ? t.billingLimit : (t.plan?.classificationLimit ?? 100);
        const percentUsed = isUnlimited ? 0 : limit > 0 ? Math.round((used / limit) * 100) : 0;
        const inputTokens = usage?.inputTokens ?? 0;
        const outputTokens = usage?.outputTokens ?? 0;
        const estimatedCostUsd = estimateTokenCostUsd(activeModelId, inputTokens, outputTokens);
        return {
          tenantId: t.id, tenantName: t.name, ownerEmail: t.ownerEmail,
          planName: meta.displayName ?? t.plan?.name ?? 'Sin plan', billingStatus: t.billingStatus,
          used, limit, percentUsed, nearLimit: percentUsed >= 80, inputTokens, outputTokens,
          avgTokensPerClassification: computeAvgTokensPerClassification(inputTokens, outputTokens, used),
          estimatedCostUsd,
          avgCostPerClassificationUsd: used > 0 ? Number((estimatedCostUsd / used).toFixed(6)) : 0,
          activeBatchJobs: t.batchJobs.filter((j) => j.status === 'PENDING' || j.status === 'PROCESSING').length,
          failedBatchJobs: t.batchJobs.filter((j) => j.status === 'FAILED').length,
        };
      }).sort((a, b) => b.percentUsed - a.percentUsed);
    },

    async listPlatformAdmins() {
      const [rows, emailProvider] = await Promise.all([
        prisma.platformAdmin.findMany({ orderBy: { createdAt: 'asc' } }),
        readCloudEmailProviderStatus(),
      ]);
      const admins: PlatformAdminRecord[] = rows.map((row) => ({
        id: row.id, email: row.email, role: toAccountRole(row.role), isActive: row.isActive,
        notes: row.notes ?? null, createdBy: row.createdBy ?? null,
        createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString(),
      }));
      return { admins, emailProvider };
    },

    async listAiQuality({ tenantId, modelFilter, q, maxConfidence, limit }) {
      const rows = await prisma.decisionArtifact.findMany({
        where: tenantId ? { tenantId } : undefined,
        orderBy: { createdAt: 'desc' },
        take: Math.max(limit * 2, 100),
        include: { tenant: { select: { name: true } } },
      });
      const filtered = rows.map(mapArtifactToSummary).filter((item) => {
        if (tenantId && item.tenantId !== tenantId) return false;
        if (modelFilter && !item.modelUsed.toLowerCase().includes(modelFilter)) return false;
        if (maxConfidence !== null && item.confidencePct > maxConfidence) return false;
        if (q && !`${item.hsCode} ${item.query} ${item.tenantName} ${item.modelUsed}`.toLowerCase().includes(q)) return false;
        return true;
      });
      return {
        artifacts: filtered.slice(0, limit),
        total: filtered.length,
        modelStats: aggregateModelStats(filtered),
        decisionStats: aggregateDecisionStats(filtered),
      };
    },

    async getAiQualityDetail(id) {
      const row = await prisma.decisionArtifact.findUnique({
        where: { id },
        include: { tenant: { select: { name: true } } },
      });
      return row ? mapArtifactToDetail(row) : null;
    },
  };
}
