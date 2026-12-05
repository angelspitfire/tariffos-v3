import { prisma, type Prisma } from '@tariffos/database';
import { LeadStatusSchema, type AdminAuditLogItem, type AdminLeadRecord } from '@tariffos/shared-types';
import { mapCloudPlanRow, mergePlanFeaturesJson } from '@/lib/admin/plan-features-codec';
import { invalidatePublicPlansCache } from '@/lib/funnel/public-plans';
import type { AdminStore } from '../types';
import { writeCloudAdminAudit } from './audit-writer';

export function createPrismaCatalogHandlers(): Pick<
  AdminStore,
  'listPlans' | 'createPlan' | 'updatePlan' | 'listLeads' | 'updateLead' | 'listAuditLogs' | 'recordAuditEvent'
> {
  return {
    async listPlans() {
      const rows = await prisma.plan.findMany({
        orderBy: { basePrice: 'asc' },
        include: { _count: { select: { tenants: true } } },
      });
      return rows.map(mapCloudPlanRow);
    },

    async createPlan(input, actor) {
      const slug = input.name.toLowerCase();
      const existing = await prisma.plan.findUnique({ where: { name: slug }, select: { id: true } });
      if (existing) return { ok: false, status: 409, error: 'Ya existe un plan con ese identificador.' };

      const created = await prisma.$transaction(async (tx) => {
        const featuresPayload = mergePlanFeaturesJson(
          {},
          {
            displayName: input.displayName, monthlyPriceUsd: input.basePrice, annualPriceUsd: input.annualPriceUsd,
            annualOnly: input.annualOnly, maxUsers: input.maxUsers, maxTrialSeats: input.maxTrialSeats,
            isPublic: input.isPublic, isArchived: false, items: input.features,
          },
          { name: slug, basePrice: input.basePrice },
        );
        const planRow = await tx.plan.create({
          data: {
            name: slug, description: input.description ?? null, basePrice: input.basePrice,
            classificationLimit: input.classificationLimit, maxClassifications: input.classificationLimit,
            maxTokens: input.maxTokens, overagePrice: input.overagePrice, allowOverage: input.allowOverage,
            features: featuresPayload as Prisma.InputJsonValue,
          },
        });
        await writeCloudAdminAudit(tx, {
          actor, action: 'plan.created', targetType: 'plan', targetId: planRow.id,
          afterState: { name: slug, basePrice: input.basePrice, classificationLimit: input.classificationLimit },
          reason: `Creación de plan ${input.displayName}`,
        });
        return planRow;
      });
      invalidatePublicPlansCache();
      return { ok: true, data: mapCloudPlanRow(created) };
    },

    async updatePlan(id, input, actor) {
      const existing = await prisma.plan.findUnique({ where: { id } });
      if (!existing) return { ok: false, status: 404, error: 'Plan not found' };

      const nextFeatures = mergePlanFeaturesJson(
        existing.features,
        {
          displayName: input.displayName, monthlyPriceUsd: input.basePrice ?? existing.basePrice,
          annualPriceUsd: input.annualPriceUsd, annualOnly: input.annualOnly, maxUsers: input.maxUsers,
          maxTrialSeats: input.maxTrialSeats, isPublic: input.isPublic, isArchived: input.isArchived,
          items: input.features,
        },
        { name: existing.name, basePrice: existing.basePrice },
      );

      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.plan.update({
          where: { id },
          data: {
            description: input.description !== undefined ? input.description : existing.description,
            basePrice: input.basePrice ?? existing.basePrice,
            classificationLimit: input.classificationLimit ?? existing.classificationLimit,
            maxClassifications: input.classificationLimit ?? existing.maxClassifications,
            maxTokens: input.maxTokens ?? existing.maxTokens,
            overagePrice: input.overagePrice ?? existing.overagePrice,
            allowOverage: input.allowOverage ?? existing.allowOverage,
            features: nextFeatures as Prisma.InputJsonValue,
          },
          include: { _count: { select: { tenants: true } } },
        });
        await writeCloudAdminAudit(tx, {
          actor, action: 'plan.updated', targetType: 'plan', targetId: id,
          beforeState: { basePrice: existing.basePrice, classificationLimit: existing.classificationLimit },
          afterState: { basePrice: row.basePrice, classificationLimit: row.classificationLimit },
          reason: input.isArchived ? 'Plan archivado' : 'Actualización de plan',
        });
        return row;
      });
      invalidatePublicPlansCache();
      return { ok: true, data: mapCloudPlanRow(updated) };
    },

    async listLeads({ status, country, query }) {
      const rows = await prisma.waitlistLead.findMany({
        where: {
          ...(status ? { status } : {}),
          ...(country ? { country } : {}),
          ...(query
            ? {
                OR: [
                  { email: { contains: query, mode: 'insensitive' } },
                  { name: { contains: query, mode: 'insensitive' } },
                  { company: { contains: query, mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows.map((row): AdminLeadRecord => ({
        id: row.id, email: row.email, name: row.name, company: row.company, phone: row.phone,
        notes: row.notes, country: row.country ?? 'VE', volume: row.volume, source: row.source,
        status: LeadStatusSchema.catch('PENDING').parse(row.status),
        approvedAt: row.approvedAt?.toISOString() ?? null, createdAt: row.createdAt.toISOString(),
      }));
    },

    async updateLead(id, input, actor) {
      const existing = await prisma.waitlistLead.findUnique({ where: { id } });
      if (!existing) return { ok: false, status: 404, error: 'Lead not found' };
      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.waitlistLead.update({
          where: { id },
          data: {
            status: input.status,
            notes: input.notes !== undefined ? input.notes : existing.notes,
            approvedAt: input.status === 'CONVERTED' ? new Date() : existing.approvedAt,
          },
        });
        await writeCloudAdminAudit(tx, {
          actor, action: 'lead.updated', targetType: 'lead', targetId: id,
          beforeState: { status: existing.status }, afterState: { status: row.status },
          reason: `Estado cambiado a ${input.status}`,
        });
        return row;
      });
      return {
        ok: true,
        data: {
          id: updated.id, email: updated.email, name: updated.name, company: updated.company, phone: updated.phone,
          notes: updated.notes, country: updated.country ?? 'VE', volume: updated.volume, source: updated.source,
          status: LeadStatusSchema.catch('PENDING').parse(updated.status),
          approvedAt: updated.approvedAt?.toISOString() ?? null, createdAt: updated.createdAt.toISOString(),
        },
      };
    },

    async listAuditLogs({ tenantId, action }) {
      const rows = await prisma.adminAuditLog.findMany({
        where: { ...(tenantId ? { tenantId } : {}), ...(action ? { action } : {}) },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows.map((row): AdminAuditLogItem => ({
        id: row.id, actorUserId: row.actorUserId, actorEmail: row.actorEmail, actorRole: row.actorRole,
        action: row.action, targetType: row.targetType, targetId: row.targetId, tenantId: row.tenantId,
        reason: row.reason, beforeState: row.beforeState, afterState: row.afterState,
        createdAt: row.createdAt.toISOString(),
      }));
    },

    async recordAuditEvent(entry) {
      await writeCloudAdminAudit(prisma, entry);
    },
  };
}
