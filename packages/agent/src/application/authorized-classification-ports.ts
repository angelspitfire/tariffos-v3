import type { WebSearchProviderOverride } from '@tariffos/env';
import type {
  ApprovalWorkflowMode,
  AuditArtifactMeta,
  ClassificationLinePayload,
  StreamProgressEvent,
} from '@tariffos/shared-types';
import type { RgiLlmRuntimeOverride } from '../adapters/rgi-llm-adapter.js';
import type { DecisionProviderMode } from '../lib/decision/provider.js';
import type {
  BatchPipelineResult,
  InvoiceItemInput,
  PipelinePorts,
  PipelineRunOptions,
} from '../lib/pipeline/types.js';

export interface QuotaCheckOutcome {
  allowed: boolean;
  status?: number;
  code?: string;
  error?: string;
}

export interface BillingQuotaPort {
  isSuperAdmin: (params: { userId?: string | null }) => Promise<boolean>;
  checkQuota: (
    tenantId: string,
    options: { requestedCount: number; isBatch: boolean },
  ) => Promise<QuotaCheckOutcome>;
}

export interface ResolvedLlmRuntimeDescriptor {
  provider: string;
  override?: RgiLlmRuntimeOverride;
}

export interface LlmRuntimeConfigPort {
  getActiveConfig: () => Promise<ResolvedLlmRuntimeDescriptor>;
}

export interface ResolvedPipelineFlagsInput {
  rgiDeepModeEnabled: boolean;
  decisionProviderOverride?: DecisionProviderMode;
  webSearchProviderOverride?: WebSearchProviderOverride;
}

export interface PipelineFlagsPort {
  resolveFlags: (params: {
    tenantId: string;
    userId?: string;
    countryCode: string;
  }) => Promise<ResolvedPipelineFlagsInput>;
}

export interface DecisionAuditPort {
  persistLineOutcome: (params: {
    tenantId: string;
    line: ClassificationLinePayload;
    query: string;
    provider: string;
    userId?: string;
    countryCode: string;
  }) => Promise<AuditArtifactMeta | undefined>;
}

export interface TenantWorkflowPolicyPort {
  getApprovalWorkflowMode: (tenantId: string) => Promise<ApprovalWorkflowMode>;
}

export interface AuthorizedClassificationDeps {
  quota: BillingQuotaPort;
  llmConfig: LlmRuntimeConfigPort;
  flags: PipelineFlagsPort;
  createPipelinePorts: (
    llmOverride?: RgiLlmRuntimeOverride,
    flagOverrides?: {
      decisionProviderOverride?: DecisionProviderMode;
      webSearchProviderOverride?: WebSearchProviderOverride;
    },
  ) => PipelinePorts;
  audit: DecisionAuditPort;
  tenantPolicy?: TenantWorkflowPolicyPort;
  classifyBatch?: (
    items: InvoiceItemInput[],
    ports: PipelinePorts,
    options: PipelineRunOptions,
  ) => Promise<BatchPipelineResult>;
}

export interface ExecuteAuthorizedClassificationParams {
  tenantId: string;
  userId?: string;
  isSuperAdmin?: boolean;
  countryCode: string;
  items: readonly InvoiceItemInput[];
  isBatch?: boolean;
  queryForAudit?: string;
  deepMode?: boolean;
  onProgress?: (event: StreamProgressEvent) => void;
}

export interface ExecuteAuthorizedClassificationResult {
  lines: ClassificationLinePayload[];
  stats: BatchPipelineResult['stats'];
  provider: string;
  approvalWorkflowMode?: ApprovalWorkflowMode;
}
