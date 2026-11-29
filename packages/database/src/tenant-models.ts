/**
 * Models in `schema.prisma` that carry a required `tenantId` column.
 * Global catalogs (`NationalTariff`, `Country`, `LegalKnowledgeChunk`, etc.)
 * and `AdminAuditLog` (nullable `tenantId`) are intentionally excluded.
 */
export const TENANT_SCOPED_MODELS = new Set<string>([
  'Membership',
  'Invitation',
  'ClassificationSession',
  'ChatMessage',
  'ProductMaster',
  'CustomClassificationRule',
  'UsageRecord',
  'DecisionArtifact',
  'FileMetadata',
  'BatchJob',
  'BatchJobItem',
  'AgentSession',
  'LangGraphCheckpoint',
  'LangGraphCheckpointWrite',
  'BillingPeriod',
  'Client',
  'Filing',
  'FilingStatusEvent',
  'FilingLine',
  'Payment',
  'DashboardIndicator',
]);

/**
 * Global catalog, system, and non-tenant-scoped models in `schema.prisma`.
 * Operations on these models bypass Capa 1 `tenantId` injection while still
 * executing inside the transaction's `tariffos_app` RLS context.
 */
export const GLOBAL_MODELS = new Set<string>([
  'Country',
  'Plan',
  'NationalTariff',
  'TariffExemptionRule',
  'TariffNodeEmbedding',
  'ExchangeRate',
  'TradeAgreement',
  'LegalKnowledgeParent',
  'LegalKnowledgeChunk',
  'GlobalLegalResource',
  'LegalDocumentChunk',
  'PermitType',
  'HsPermitRequirement',
  'SystemSetting',
  'WaitlistLead',
  'UserProfile',
  'GeminiCache',
  'Webhook',
  'AdminAuditLog',
  'PlatformAdmin',
  'KnowledgeCollection',
  'KnowledgeFile',
]);

/** Returns true when `model` requires automatic `tenantId` scoping in Capa 1. */
export function isTenantScopedModel(model?: string): boolean {
  if (!model) return false;
  return TENANT_SCOPED_MODELS.has(model);
}

/** Returns true when `model` is an explicit global/system model without `tenantId` scoping. */
export function isGlobalModel(model?: string): boolean {
  if (!model) return false;
  return GLOBAL_MODELS.has(model);
}
