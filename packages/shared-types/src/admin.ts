import { z } from 'zod';

export const PlatformRoleSchema = z.enum(['user', 'support', 'ops_billing', 'super_admin']);
export type PlatformRole = z.infer<typeof PlatformRoleSchema>;

export const AdminPermissionSchema = z.enum([
  'admin:read',
  'plans:manage',
  'leads:manage',
  'tenants:onboard',
  'tenants:manage',
  'tenants:deactivate',
  'billing:read',
  'billing:approve',
  'usage:read',
  'audit:read',
  'admins:manage',
  'settings:manage',
  'ai_quality:read',
  'ingestion:read',
  'ingestion:manage',
]);
export type AdminPermission = z.infer<typeof AdminPermissionSchema>;

export const TenantBillingStatusSchema = z.enum(['ACTIVE', 'PAST_DUE', 'CANCELED', 'TRIALING']);
export type TenantBillingStatus = z.infer<typeof TenantBillingStatusSchema>;

export const PlanFeaturesMetaSchema = z.object({
  displayName: z.string().optional(),
  monthlyPriceUsd: z.number().nonnegative().optional(),
  annualPriceUsd: z.number().nonnegative().optional(),
  annualOnly: z.boolean().optional(),
  oneTimeOnly: z.boolean().optional(),
  customPricing: z.boolean().optional(),
  allowBatch: z.boolean().optional(),
  creditableDays: z.number().int().positive().optional(),
  maxUsers: z.number().int().positive().optional(),
  isPublic: z.boolean().default(true),
  isArchived: z.boolean().default(false),
  badge: z.string().optional(),
  items: z.array(z.string()).default([]),
});
export type PlanFeaturesMeta = z.infer<typeof PlanFeaturesMetaSchema>;

const PlanBaseFields = {
  name: z.string().trim().min(2).max(60),
  displayName: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).optional(),
  basePrice: z.number().nonnegative(),
  annualPriceUsd: z.number().nonnegative().optional(),
  annualOnly: z.boolean(),
  classificationLimit: z.number().int().nonnegative(),
  maxTokens: z.number().int().nonnegative(),
  maxUsers: z.number().int().positive(),
  overagePrice: z.number().nonnegative(),
  allowOverage: z.boolean(),
  isPublic: z.boolean(),
  maxTrialSeats: z.number().int().positive().nullable().optional(),
  features: z.array(z.string().trim().min(1)),
};

export const CreatePlanInputSchema = z.object({
  ...PlanBaseFields,
  annualOnly: PlanBaseFields.annualOnly.default(false),
  maxTokens: PlanBaseFields.maxTokens.default(1_000_000),
  maxUsers: PlanBaseFields.maxUsers.default(1),
  overagePrice: PlanBaseFields.overagePrice.default(0),
  allowOverage: PlanBaseFields.allowOverage.default(false),
  isPublic: PlanBaseFields.isPublic.default(true),
  features: PlanBaseFields.features.default([]),
});
export type CreatePlanInput = z.infer<typeof CreatePlanInputSchema>;

export const UpdatePlanInputSchema = z.object(PlanBaseFields).partial().extend({
  isArchived: z.boolean().optional(),
});
export type UpdatePlanInput = z.infer<typeof UpdatePlanInputSchema>;

export const AdminPlanRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  displayName: z.string(),
  description: z.string().nullable(),
  basePrice: z.number(),
  annualPriceUsd: z.number(),
  annualOnly: z.boolean(),
  classificationLimit: z.number().int(),
  maxTokens: z.number().int(),
  maxUsers: z.number().int(),
  overagePrice: z.number(),
  allowOverage: z.boolean(),
  isPublic: z.boolean(),
  isArchived: z.boolean(),
  maxTrialSeats: z.number().int().positive().nullable().optional(),
  features: z.array(z.string()),
  tenantCount: z.number().int().nonnegative(),
});
export type AdminPlanRecord = z.infer<typeof AdminPlanRecordSchema>;

export const LeadStatusSchema = z.enum(['PENDING', 'CONTACTED', 'CONVERTED', 'DISCARDED']);
export type LeadStatus = z.infer<typeof LeadStatusSchema>;

export const CreateLeadInputSchema = z.object({
  email: z.string().trim().email(),
  name: z.string().trim().max(120).optional(),
  company: z.string().trim().max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  country: z.string().trim().length(2).default('VE'),
  volume: z.string().trim().max(80).optional(),
  source: z.string().trim().max(80).optional(),
  landingPath: z.string().trim().max(200).optional(),
  referrer: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(600).optional(),
});
export type CreateLeadInput = z.infer<typeof CreateLeadInputSchema>;

export const UpdateLeadInputSchema = z.object({
  status: LeadStatusSchema,
  notes: z.string().trim().max(600).optional(),
});
export type UpdateLeadInput = z.infer<typeof UpdateLeadInputSchema>;

export const AdminLeadRecordSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  company: z.string().nullable(),
  phone: z.string().nullable(),
  notes: z.string().nullable(),
  country: z.string(),
  volume: z.string().nullable(),
  source: z.string().nullable(),
  status: LeadStatusSchema,
  approvedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type AdminLeadRecord = z.infer<typeof AdminLeadRecordSchema>;
