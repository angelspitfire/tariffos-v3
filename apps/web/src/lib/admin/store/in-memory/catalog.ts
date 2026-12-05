import type { AdminLeadRecord, AdminPlanRecord, AdminUsageRow } from '@tariffos/shared-types';
import {
  aggregateDecisionStats,
  aggregateModelStats,
  createOfflineDecisionArtifacts,
} from '@/lib/admin/ai-quality-mapper';
import { computeAvgTokensPerClassification, estimateTokenCostUsd } from '@tariffos/runtime';
import { appendOfflineAudit, findOfflinePlan, getOfflineAdminState } from '@/lib/admin/offline-store';
import type { AdminStore } from '../types';

export function createInMemoryCatalogHandlers(): Pick<
  AdminStore,
  | 'listPlans'
  | 'createPlan'
  | 'updatePlan'
  | 'listLeads'
  | 'updateLead'
  | 'listAuditLogs'
  | 'recordAuditEvent'
  | 'getOverview'
  | 'getUsage'
  | 'listPlatformAdmins'
  | 'listAiQuality'
  | 'getAiQualityDetail'
> {
  return {
    async listPlans() {
      return [...getOfflineAdminState().plans];
    },

    async createPlan(input, actor) {
      const state = getOfflineAdminState();
      const slug = input.name.toLowerCase();
      if (state.plans.some((p) => p.name.toLowerCase() === slug)) {
        return { ok: false, status: 409, error: 'Ya existe un plan con ese identificador.' };
      }
      const plan: AdminPlanRecord = {
        id: slug, name: slug, displayName: input.displayName, description: input.description ?? null,
        basePrice: input.basePrice, annualPriceUsd: input.annualPriceUsd ?? input.basePrice * 10,
        annualOnly: input.annualOnly, classificationLimit: input.classificationLimit,
        maxTokens: input.maxTokens, maxUsers: input.maxUsers, overagePrice: input.overagePrice,
        allowOverage: input.allowOverage, isPublic: input.isPublic, isArchived: false,
        maxTrialSeats: input.maxTrialSeats ?? null, features: input.features, tenantCount: 0,
      };
      state.plans.push(plan);
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'plan.created', targetType: 'plan', targetId: plan.id, tenantId: null,
        reason: `Creación de plan ${plan.displayName}`, beforeState: null, afterState: plan,
      });
      return { ok: true, data: plan };
    },

    async updatePlan(id, input, actor) {
      const state = getOfflineAdminState();
      const index = state.plans.findIndex((p) => p.id === id);
      if (index === -1) return { ok: false, status: 404, error: 'Plan not found' };
      const prev = state.plans[index];
      const updated: AdminPlanRecord = {
        ...prev,
        displayName: input.displayName ?? prev.displayName,
        description: input.description !== undefined ? input.description : prev.description,
        basePrice: input.basePrice ?? prev.basePrice,
        annualPriceUsd: input.annualPriceUsd ?? prev.annualPriceUsd,
        annualOnly: input.annualOnly ?? prev.annualOnly,
        classificationLimit: input.classificationLimit ?? prev.classificationLimit,
        maxTokens: input.maxTokens ?? prev.maxTokens,
        maxUsers: input.maxUsers ?? prev.maxUsers,
        overagePrice: input.overagePrice ?? prev.overagePrice,
        allowOverage: input.allowOverage ?? prev.allowOverage,
        isPublic: input.isPublic ?? prev.isPublic,
        isArchived: input.isArchived ?? prev.isArchived,
        maxTrialSeats: input.maxTrialSeats !== undefined ? input.maxTrialSeats : prev.maxTrialSeats,
        features: input.features ?? prev.features,
      };
      state.plans[index] = updated;
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'plan.updated', targetType: 'plan', targetId: id, tenantId: null,
        reason: input.isArchived ? 'Plan archivado' : 'Actualización de plan', beforeState: prev, afterState: updated,
      });
      return { ok: true, data: updated };
    },

    async listLeads({ status, country, query }) {
      let leads: AdminLeadRecord[] = [...getOfflineAdminState().leads];
      if (status) leads = leads.filter((l) => l.status === status);
      if (country) leads = leads.filter((l) => l.country.toUpperCase() === country);
      if (query) {
        leads = leads.filter((l) =>
          l.email.toLowerCase().includes(query) ||
          (l.name ?? '').toLowerCase().includes(query) ||
          (l.company ?? '').toLowerCase().includes(query));
      }
      return leads;
    },

    async updateLead(id, input, actor) {
      const state = getOfflineAdminState();
      const index = state.leads.findIndex((l) => l.id === id);
      if (index === -1) return { ok: false, status: 404, error: 'Lead not found' };
      const prev = state.leads[index];
      const updated: AdminLeadRecord = {
        ...prev, status: input.status,
        notes: input.notes !== undefined ? input.notes : prev.notes,
        approvedAt: input.status === 'CONVERTED' ? new Date().toISOString() : prev.approvedAt,
      };
      state.leads[index] = updated;
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'lead.updated', targetType: 'lead', targetId: id, tenantId: null,
        reason: `Estado cambiado a ${input.status}`, beforeState: { status: prev.status }, afterState: { status: updated.status },
      });
      return { ok: true, data: updated };
    },

    async listAuditLogs({ tenantId, action }) {
      let logs = [...getOfflineAdminState().auditLogs];
      if (tenantId) logs = logs.filter((l) => l.tenantId === tenantId);
      if (action) logs = logs.filter((l) => l.action === action);
      return logs;
    },

    async recordAuditEvent(entry) {
      appendOfflineAudit({
        actorUserId: entry.actor.userId, actorEmail: entry.actor.userEmail, actorRole: entry.actor.role,
        action: entry.action, targetType: entry.targetType, targetId: entry.targetId,
        tenantId: entry.tenantId ?? null, reason: entry.reason ?? null,
        beforeState: entry.beforeState ?? null, afterState: entry.afterState ?? null,
      });
    },

    async getOverview() {
      const state = getOfflineAdminState();
      const pendingPayments = state.payments.filter((p) => p.status === 'pending_verification');
      return {
        totalTenants: state.tenants.length,
        activeTenants: state.tenants.filter((t) => t.billingStatus === 'ACTIVE').length,
        trialingTenants: state.tenants.filter((t) => t.billingStatus === 'TRIALING').length,
        canceledTenants: state.tenants.filter((t) => t.billingStatus === 'CANCELED').length,
        pendingPayments: pendingPayments.length,
        pendingPaymentsAmountUsd: pendingPayments.reduce((acc, p) => acc + p.amount, 0),
        pendingLeads: state.leads.filter((l) => l.status === 'PENDING').length,
        totalLeads: state.leads.length,
        totalPlans: state.plans.filter((p) => !p.isArchived).length,
        monthlyClassifications: state.tenants.reduce((acc, t) => acc + t.usedThisMonth, 0),
        monthlyTokens: state.tenants.reduce((acc, t) => acc + t.inputTokensThisMonth + t.outputTokensThisMonth, 0),
        nearLimitTenants: state.tenants.filter((t) => t.billingLimit > 0 && t.usedThisMonth / t.billingLimit >= 0.8).length,
      };
    },

    async getUsage() {
      return getOfflineAdminState().tenants.map((t): AdminUsageRow => {
        const plan = findOfflinePlan(t.planId);
        const limit = t.billingLimit > 0 ? t.billingLimit : 100;
        const percentUsed = Math.round((t.usedThisMonth / limit) * 100);
        const estimatedCostUsd = estimateTokenCostUsd(null, t.inputTokensThisMonth, t.outputTokensThisMonth);
        return {
          tenantId: t.id, tenantName: t.name, ownerEmail: t.ownerEmail,
          planName: plan?.displayName ?? t.planId ?? 'Sin plan', billingStatus: t.billingStatus,
          used: t.usedThisMonth, limit, percentUsed, nearLimit: percentUsed >= 80,
          inputTokens: t.inputTokensThisMonth, outputTokens: t.outputTokensThisMonth,
          avgTokensPerClassification: computeAvgTokensPerClassification(t.inputTokensThisMonth, t.outputTokensThisMonth, t.usedThisMonth),
          estimatedCostUsd,
          avgCostPerClassificationUsd: t.usedThisMonth > 0 ? Number((estimatedCostUsd / t.usedThisMonth).toFixed(6)) : 0,
          activeBatchJobs: t.activeBatchJobs, failedBatchJobs: t.failedBatchJobs,
        };
      }).sort((a, b) => b.percentUsed - a.percentUsed);
    },

    async listPlatformAdmins() {
      const { getSuperAdminEmailProviderStatus } = await import('@tariffos/database');
      return { admins: getOfflineAdminState().platformAdmins, emailProvider: getSuperAdminEmailProviderStatus() };
    },

    async listAiQuality({ tenantId, modelFilter, q, maxConfidence, limit }) {
      const filtered = createOfflineDecisionArtifacts().filter((item) => {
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
      return createOfflineDecisionArtifacts().find((a) => a.id === id) ?? null;
    },
  };
}
