import type {
  AdminAiQualityArtifactDetail,
  AdminAiQualityArtifactSummary,
  AdminAiQualityDecisionStats,
  AdminAiQualityModelStat,
  AdminAuditLogItem,
  AdminLeadRecord,
  AdminOnboardTenantInput,
  AdminPlanRecord,
  AdminRecordManualPaymentInput,
  AdminTenantPatch,
  AdminTenantSummary,
  AdminUsageRow,
  AdminVerifyPaymentInput,
  CreatePlanInput,
  CountryConfigInput,
  CountryIngestionSummary,
  DeactivateTenantInput,
  LeadStatus,
  LegalDocumentStatus,
  LegalDocumentUploadInput,
  LegalDraftDiff,
  LegalDraftSummary,
  ManualPaymentRecord,
  OffboardUserInput,
  PlatformAdminRecord,
  PublishDraftResult,
  SignedUploadRequest,
  SignedUploadResponse,
  UpdateLeadInput,
  UpdatePlanInput,
} from '@tariffos/shared-types';
import type { PlatformAdminContext } from '../admin-session';

export type AdminStoreMode = 'offline' | 'cloud';

export type AdminStoreResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; code?: string };

export interface AdminOverviewData {
  totalTenants: number;
  activeTenants: number;
  trialingTenants: number;
  canceledTenants: number;
  pendingPayments: number;
  pendingPaymentsAmountUsd: number;
  pendingLeads: number;
  totalLeads: number;
  totalPlans: number;
  monthlyClassifications: number;
  monthlyTokens: number;
  nearLimitTenants: number;
}

export interface AdminAuditEventInput {
  actor: PlatformAdminContext;
  action: string;
  targetType: string;
  targetId: string;
  tenantId?: string | null;
  reason?: string | null;
  beforeState?: unknown;
  afterState?: unknown;
}

export interface AdminAiQualityQuery {
  tenantId?: string;
  modelFilter?: string;
  q?: string;
  maxConfidence: number | null;
  limit: number;
}

export interface AdminAiQualityListResult {
  artifacts: AdminAiQualityArtifactSummary[];
  total: number;
  modelStats: AdminAiQualityModelStat[];
  decisionStats?: AdminAiQualityDecisionStats;
}

export interface AdminEmailProviderStatus {
  configured: boolean;
  provider: string;
  fromAddress: string | null;
}

export interface AdminStore {
  readonly mode: AdminStoreMode;
  listPlans(): Promise<AdminPlanRecord[]>;
  createPlan(input: CreatePlanInput, actor: PlatformAdminContext): Promise<AdminStoreResult<AdminPlanRecord>>;
  updatePlan(id: string, input: UpdatePlanInput, actor: PlatformAdminContext): Promise<AdminStoreResult<AdminPlanRecord>>;
  listLeads(filters: { status?: string; country?: string; query?: string }): Promise<AdminLeadRecord[]>;
  updateLead(id: string, input: UpdateLeadInput, actor: PlatformAdminContext): Promise<AdminStoreResult<AdminLeadRecord>>;
  listPayments(statusFilter?: string): Promise<ManualPaymentRecord[]>;
  recordManualPayment(input: AdminRecordManualPaymentInput, actor: PlatformAdminContext): Promise<AdminStoreResult<ManualPaymentRecord>>;
  verifyPayment(input: AdminVerifyPaymentInput, actor: PlatformAdminContext): Promise<AdminStoreResult<ManualPaymentRecord>>;
  getReceiptSignedUrl(key: string): Promise<AdminStoreResult<string>>;
  listAuditLogs(filters: { tenantId?: string; action?: string }): Promise<AdminAuditLogItem[]>;
  recordAuditEvent(input: AdminAuditEventInput): Promise<void>;
  getOverview(now?: Date): Promise<AdminOverviewData>;
  getUsage(month: number, year: number): Promise<AdminUsageRow[]>;
  listPlatformAdmins(): Promise<{ admins: PlatformAdminRecord[]; emailProvider: AdminEmailProviderStatus }>;
  listAiQuality(query: AdminAiQualityQuery): Promise<AdminAiQualityListResult>;
  getAiQualityDetail(id: string): Promise<AdminAiQualityArtifactDetail | null>;
  listTenants(filters: { query?: string; status?: string; planId?: string; countryCode?: string }): Promise<AdminTenantSummary[]>;
  getTenantDetail(id: string): Promise<Record<string, unknown> | null>;
  patchTenant(id: string, input: AdminTenantPatch, actor: PlatformAdminContext): Promise<AdminStoreResult<Record<string, unknown>>>;
  onboardTenant(
    input: AdminOnboardTenantInput,
    actor: PlatformAdminContext,
    authOrigin: string,
  ): Promise<AdminStoreResult<{ tenant: { id: string } & Record<string, unknown>; invited: boolean }>>;
  deactivateTenant(id: string, input: DeactivateTenantInput, actor: PlatformAdminContext): Promise<AdminStoreResult<Record<string, unknown>>>;
  reactivateTenant(id: string, input: { reason: string; unbanMembers: boolean }, actor: PlatformAdminContext): Promise<AdminStoreResult<Record<string, unknown>>>;
  offboardMember(tenantId: string, userId: string, input: OffboardUserInput, actor: PlatformAdminContext): Promise<AdminStoreResult<{ removedUserId: string }>>;
  listIngestionCountries(): Promise<CountryIngestionSummary[]>;
  upsertIngestionCountry(input: CountryConfigInput, actor: PlatformAdminContext): Promise<CountryConfigInput>;
  listIngestionDocuments(countryCode: string, status?: LegalDocumentStatus): Promise<LegalDraftSummary[]>;
  stageIngestionDocument(
    input: LegalDocumentUploadInput,
    actor: PlatformAdminContext,
  ): Promise<AdminStoreResult<{ queued: boolean; document?: LegalDraftSummary; parentId?: string }>>;
  getIngestionDraftDiff(id: string): Promise<AdminStoreResult<LegalDraftDiff>>;
  publishIngestionDraft(
    id: string,
    actor: PlatformAdminContext,
  ): Promise<AdminStoreResult<PublishDraftResult & { indexingEnqueued?: boolean; warning?: string }>>;
  discardIngestionDraft(id: string, actor: PlatformAdminContext): Promise<AdminStoreResult<{ deletedId: string }>>;
  createIngestionUploadUrl(input: SignedUploadRequest): Promise<AdminStoreResult<SignedUploadResponse>>;
}

export type { LeadStatus };
