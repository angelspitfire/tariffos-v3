import type { AdminTenantSummary } from '@tariffos/shared-types';
import { appendOfflineAudit, findOfflinePlan, getOfflineAdminState } from '@/lib/admin/offline-store';
import type { OfflineTenantRecord } from '@/lib/admin/offline-seed';
import type { AdminStore } from '../types';

export function createInMemoryTenantHandlers(): Pick<
  AdminStore,
  'listTenants' | 'getTenantDetail' | 'patchTenant' | 'onboardTenant' | 'deactivateTenant' | 'reactivateTenant' | 'offboardMember'
> {
  return {
    async listTenants({ query, status, planId, countryCode }) {
      let rows = getOfflineAdminState().tenants.map((t): AdminTenantSummary => {
        const plan = findOfflinePlan(t.planId);
        return {
          id: t.id, name: t.name, taxId: t.taxId, ownerName: t.ownerName, ownerEmail: t.ownerEmail,
          countryCode: t.countryCode, planId: t.planId, planName: plan?.displayName ?? t.planId ?? 'Sin plan',
          billingStatus: t.billingStatus, billingLimit: t.billingLimit, allowOverage: t.allowOverage,
          memberCount: t.members.length, usedThisMonth: t.usedThisMonth,
          inputTokensThisMonth: t.inputTokensThisMonth, outputTokensThisMonth: t.outputTokensThisMonth,
          createdAt: t.createdAt,
        };
      });
      if (status) rows = rows.filter((r) => r.billingStatus === status);
      if (planId) rows = rows.filter((r) => r.planId === planId);
      if (countryCode) rows = rows.filter((r) => r.countryCode.toUpperCase() === countryCode);
      if (query) {
        rows = rows.filter(
          (r) =>
            r.name.toLowerCase().includes(query) ||
            (r.ownerEmail ?? '').toLowerCase().includes(query) ||
            (r.taxId ?? '').toLowerCase().includes(query),
        );
      }
      return rows;
    },

    async getTenantDetail(id) {
      const state = getOfflineAdminState();
      const tenant = state.tenants.find((t) => t.id === id);
      if (!tenant) return null;
      const plan = findOfflinePlan(tenant.planId);
      const now = new Date();
      return {
        ...tenant,
        planName: plan?.displayName ?? tenant.planId ?? 'Sin plan',
        payments: state.payments.filter((p) => p.tenantId === id),
        usageHistory: [{
          month: now.getMonth() + 1,
          year: now.getFullYear(),
          count: tenant.usedThisMonth,
          inputTokens: tenant.inputTokensThisMonth,
          outputTokens: tenant.outputTokensThisMonth,
        }],
        batchJobs: [],
      };
    },

    async patchTenant(id, input, actor) {
      const tenant = getOfflineAdminState().tenants.find((t) => t.id === id);
      if (!tenant) return { ok: false, status: 404, error: 'Tenant not found' };
      const prev = { planId: tenant.planId, billingLimit: tenant.billingLimit, billingStatus: tenant.billingStatus };
      if (input.planId) {
        const plan = findOfflinePlan(input.planId);
        tenant.planId = plan?.id ?? input.planId;
        if (!input.billingLimit && plan) tenant.billingLimit = plan.classificationLimit;
      }
      if (input.billingLimit !== undefined) tenant.billingLimit = input.billingLimit;
      if (input.billingStatus !== undefined) tenant.billingStatus = input.billingStatus;
      if (input.allowOverage !== undefined) tenant.allowOverage = input.allowOverage;
      if (input.countryCode !== undefined) tenant.countryCode = input.countryCode;
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'tenant.updated', targetType: 'tenant', targetId: id, tenantId: id, reason: input.reason,
        beforeState: prev, afterState: { planId: tenant.planId, billingLimit: tenant.billingLimit, billingStatus: tenant.billingStatus },
      });
      return { ok: true, data: tenant as unknown as Record<string, unknown> };
    },

    async onboardTenant(input, actor) {
      const state = getOfflineAdminState();
      const plan = findOfflinePlan(input.planId);
      const ownerEmail = input.ownerEmail.toLowerCase();
      const limit = input.billingLimit ?? plan?.classificationLimit ?? 100;
      const tenantId = `ten-${Date.now()}`;
      const userId = `usr-${Date.now()}`;
      const tenant: OfflineTenantRecord = {
        id: tenantId, name: input.companyName, taxId: input.taxId ?? null, ownerName: input.ownerName,
        ownerEmail, countryCode: input.countryCode, planId: plan?.id ?? input.planId,
        billingStatus: input.billingStatus, billingLimit: limit, allowOverage: input.allowOverage ?? plan?.allowOverage ?? false,
        createdAt: new Date().toISOString(),
        members: [{ userId, email: ownerEmail, name: input.ownerName, role: 'OWNER' }],
        usedThisMonth: 0, inputTokensThisMonth: 0, outputTokensThisMonth: 0, activeBatchJobs: 0, failedBatchJobs: 0,
      };
      state.tenants.unshift(tenant);
      if (plan) plan.tenantCount += 1;
      if (input.leadId) {
        const lead = state.leads.find((l) => l.id === input.leadId);
        if (lead) { lead.status = 'CONVERTED'; lead.approvedAt = new Date().toISOString(); }
      }
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'tenant.onboarded', targetType: 'tenant', targetId: tenantId, tenantId,
        reason: `Onboarding asistido (${input.billingStatus})`, beforeState: null,
        afterState: { companyName: input.companyName, ownerEmail, planId: tenant.planId },
      });
      return { ok: true, data: { tenant: tenant as unknown as { id: string } & Record<string, unknown>, invited: input.sendInviteEmail } };
    },

    async deactivateTenant(id, input, actor) {
      const tenant = getOfflineAdminState().tenants.find((t) => t.id === id);
      if (!tenant) return { ok: false, status: 404, error: 'Tenant not found' };
      const prevStatus = tenant.billingStatus;
      tenant.billingStatus = 'CANCELED';
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'tenant.deactivated', targetType: 'tenant', targetId: id, tenantId: id, reason: input.reason,
        beforeState: { billingStatus: prevStatus }, afterState: { billingStatus: 'CANCELED', banSoleMembers: input.banSoleMembers },
      });
      return { ok: true, data: tenant as unknown as Record<string, unknown> };
    },

    async reactivateTenant(id, input, actor) {
      const tenant = getOfflineAdminState().tenants.find((t) => t.id === id);
      if (!tenant) return { ok: false, status: 404, error: 'Tenant not found' };
      const prevStatus = tenant.billingStatus;
      tenant.billingStatus = 'ACTIVE';
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'tenant.reactivated', targetType: 'tenant', targetId: id, tenantId: id, reason: input.reason,
        beforeState: { billingStatus: prevStatus }, afterState: { billingStatus: 'ACTIVE' },
      });
      return { ok: true, data: tenant as unknown as Record<string, unknown> };
    },

    async offboardMember(tenantId, userId, input, actor) {
      const tenant = getOfflineAdminState().tenants.find((t) => t.id === tenantId);
      if (!tenant) return { ok: false, status: 404, error: 'Tenant not found' };
      const member = tenant.members.find((m) => m.userId === userId);
      if (!member) return { ok: false, status: 404, error: 'Member not found' };
      tenant.members = tenant.members.filter((m) => m.userId !== userId);
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'user.offboarded', targetType: 'user', targetId: userId, tenantId, reason: input.reason,
        beforeState: { email: member.email, role: member.role },
        afterState: { removedFromTenant: tenantId, banAuthAccount: input.banAuthAccount },
      });
      return { ok: true, data: { removedUserId: userId } };
    },
  };
}
