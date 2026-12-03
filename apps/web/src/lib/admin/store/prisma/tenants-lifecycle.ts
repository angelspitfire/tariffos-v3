import { prisma } from '@tariffos/database';
import { resolveOrInviteCloudUser } from '@/lib/admin/supabase-invite';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { AdminStore } from '../types';
import { isInternalTariffosPlan, writeCloudAdminAudit } from './audit-writer';

export function createPrismaTenantLifecycleHandlers(): Pick<
  AdminStore,
  'onboardTenant' | 'deactivateTenant' | 'reactivateTenant' | 'offboardMember'
> {
  return {
    async onboardTenant(input, actor, authOrigin) {
      const ownerEmail = input.ownerEmail.toLowerCase();
      const plan =
        (await prisma.plan.findUnique({ where: { id: input.planId } })) ??
        (await prisma.plan.findUnique({ where: { name: input.planId } }));
      if (!plan) return { ok: false, status: 404, error: `Plan ${input.planId} not found` };

      if (await isInternalTariffosPlan(plan.name)) {
        const targetAdmin = await prisma.platformAdmin?.findUnique({
          where: { email: ownerEmail }, select: { isActive: true },
        });
        if (!targetAdmin?.isActive) {
          return { ok: false, status: 403, error: 'El plan TariffOS Interno es exclusivo para cuentas internas de TariffOS.' };
        }
      }

      const provisioned = await resolveOrInviteCloudUser(ownerEmail, input.ownerName, input.sendInviteEmail, authOrigin);
      const effectiveLimit = input.billingLimit ?? plan.classificationLimit;

      const tenant = await prisma.$transaction(async (tx) => {
        await tx.userProfile.upsert({
          where: { id: provisioned.userId },
          update: { fullName: input.ownerName, companyName: input.companyName },
          create: { id: provisioned.userId, fullName: input.ownerName, companyName: input.companyName },
        });
        const created = await tx.tenant.create({
          data: {
            name: input.companyName, taxId: input.taxId ?? null, countryCode: input.countryCode,
            ownerName: input.ownerName, ownerEmail, planId: plan.id, billingStatus: input.billingStatus,
            billingLimit: effectiveLimit, allowOverage: input.allowOverage ?? plan.allowOverage,
            isOnboarded: true, onboardedAt: new Date(),
            memberships: {
              create: { userId: provisioned.userId, role: 'OWNER', email: ownerEmail, name: input.ownerName, position: 'Agente Aduanal' },
            },
          },
        });
        if (input.leadId) {
          await tx.waitlistLead.update({ where: { id: input.leadId }, data: { status: 'CONVERTED', approvedAt: new Date() } });
        }
        await writeCloudAdminAudit(tx, {
          actor, action: 'tenant.onboarded', targetType: 'tenant', targetId: created.id, tenantId: created.id,
          afterState: { companyName: input.companyName, ownerEmail, planId: plan.id },
          reason: 'Onboarding asistido desde consola admin',
        });
        return created;
      });
      return { ok: true, data: { tenant: tenant as unknown as { id: string } & Record<string, unknown>, invited: provisioned.invited } };
    },

    async deactivateTenant(id, input, actor) {
      const existing = await prisma.tenant.findUnique({ where: { id }, include: { memberships: { select: { userId: true } } } });
      if (!existing) return { ok: false, status: 404, error: 'Tenant not found' };

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.tenant.update({ where: { id }, data: { billingStatus: 'CANCELED' } });
        if (input.revokePendingInvites) {
          await tx.invitation.updateMany({ where: { tenantId: id, status: 'PENDING' }, data: { status: 'REVOKED' } });
        }
        await writeCloudAdminAudit(tx, {
          actor, action: 'tenant.deactivated', targetType: 'tenant', targetId: id, tenantId: id,
          beforeState: { billingStatus: existing.billingStatus },
          afterState: { billingStatus: 'CANCELED', revokePendingInvites: input.revokePendingInvites },
          reason: input.reason,
        });
        return row;
      });

      if (input.banSoleMembers && existing.memberships.length > 0) {
        const supabaseAdmin = createSupabaseAdminClient();
        await Promise.all(existing.memberships.map(async (member) => {
          const otherMemberships = await prisma.membership.count({ where: { userId: member.userId, tenantId: { not: id } } });
          if (otherMemberships === 0) await supabaseAdmin.auth.admin.updateUserById(member.userId, { ban_duration: '876000h' });
        }));
      }
      return { ok: true, data: updated as unknown as Record<string, unknown> };
    },

    async reactivateTenant(id, input, actor) {
      const existing = await prisma.tenant.findUnique({ where: { id }, include: { memberships: { select: { userId: true } } } });
      if (!existing) return { ok: false, status: 404, error: 'Tenant not found' };

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.tenant.update({ where: { id }, data: { billingStatus: 'ACTIVE' } });
        await writeCloudAdminAudit(tx, {
          actor, action: 'tenant.reactivated', targetType: 'tenant', targetId: id, tenantId: id,
          beforeState: { billingStatus: existing.billingStatus }, afterState: { billingStatus: 'ACTIVE' }, reason: input.reason,
        });
        return row;
      });

      if (input.unbanMembers && existing.memberships.length > 0) {
        const supabaseAdmin = createSupabaseAdminClient();
        await Promise.all(existing.memberships.map((member) => supabaseAdmin.auth.admin.updateUserById(member.userId, { ban_duration: 'none' })));
      }
      return { ok: true, data: updated as unknown as Record<string, unknown> };
    },

    async offboardMember(tenantId, userId, input, actor) {
      const membership = await prisma.membership.findUnique({ where: { userId_tenantId: { userId, tenantId } } });
      if (!membership) return { ok: false, status: 404, error: 'Member not found' };

      await prisma.$transaction(async (tx) => {
        await tx.membership.delete({ where: { userId_tenantId: { userId, tenantId } } });
        await writeCloudAdminAudit(tx, {
          actor, action: 'user.offboarded', targetType: 'user', targetId: userId, tenantId,
          beforeState: { email: membership.email, role: membership.role },
          afterState: { removedFromTenant: tenantId, banAuthAccount: input.banAuthAccount },
          reason: input.reason,
        });
      });

      if (input.banAuthAccount) {
        const remaining = await prisma.membership.count({ where: { userId } });
        if (remaining === 0) {
          const supabaseAdmin = createSupabaseAdminClient();
          await supabaseAdmin.auth.admin.updateUserById(userId, { ban_duration: '876000h' });
        }
      }
      return { ok: true, data: { removedUserId: userId } };
    },
  };
}
