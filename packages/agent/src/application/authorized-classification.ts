import { classifyInvoiceBatch } from '../lib/pipeline/orchestrator.js';
import { SUPPORTED_LIVE_COUNTRIES, isSupportedLiveCountry } from '../lib/pipeline/thresholds.js';
import type {
  AuthorizedClassificationDeps,
  BillingQuotaPort,
  DecisionAuditPort,
  ExecuteAuthorizedClassificationParams,
  ExecuteAuthorizedClassificationResult,
  LlmRuntimeConfigPort,
  PipelineFlagsPort,
  QuotaCheckOutcome,
  ResolvedLlmRuntimeDescriptor,
  ResolvedPipelineFlagsInput,
  TenantWorkflowPolicyPort,
} from './authorized-classification-ports.js';

export type {
  AuthorizedClassificationDeps,
  BillingQuotaPort,
  DecisionAuditPort,
  ExecuteAuthorizedClassificationParams,
  ExecuteAuthorizedClassificationResult,
  LlmRuntimeConfigPort,
  PipelineFlagsPort,
  QuotaCheckOutcome,
  ResolvedLlmRuntimeDescriptor,
  ResolvedPipelineFlagsInput,
  TenantWorkflowPolicyPort,
};

export class AuthorizedClassificationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'AuthorizedClassificationError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Pure hexagonal application use-case for live authorized classification (`1..N` lines).
 * Enforces supported live country, fail-closed tenant quota, runtime LLM & feature flags,
 * pipeline execution, and per-line `DecisionArtifact` + usage persistence before returning.
 */
export async function executeAuthorizedClassification(
  params: ExecuteAuthorizedClassificationParams,
  deps: AuthorizedClassificationDeps,
): Promise<ExecuteAuthorizedClassificationResult> {
  if (!isSupportedLiveCountry(params.countryCode)) {
    throw new AuthorizedClassificationError(
      `La jurisdicción ${params.countryCode} aún no tiene arancel cargado en modo Cloud. Disponible actualmente: ${SUPPORTED_LIVE_COUNTRIES.join(', ')}.`,
      422,
      'UNSUPPORTED_COUNTRY',
    );
  }

  const bypassQuota =
    Boolean(params.isSuperAdmin) ||
    (params.userId ? await deps.quota.isSuperAdmin({ userId: params.userId }) : false);

  const isBatch = params.isBatch ?? params.items.length > 1;
  if (!bypassQuota) {
    const quota = await deps.quota.checkQuota(params.tenantId, {
      requestedCount: Math.max(1, params.items.length),
      isBatch,
    });
    if (!quota.allowed) {
      throw new AuthorizedClassificationError(
        quota.error ?? 'Classification quota reached',
        quota.status ?? 402,
        quota.code ?? 'LIMIT_REACHED',
      );
    }
  }

  const [llmConfig, flags, approvalWorkflowMode] = await Promise.all([
    deps.llmConfig.getActiveConfig(),
    deps.flags.resolveFlags({
      tenantId: params.tenantId,
      userId: params.userId,
      countryCode: params.countryCode,
    }),
    deps.tenantPolicy
      ? deps.tenantPolicy.getApprovalWorkflowMode(params.tenantId)
      : Promise.resolve(undefined),
  ]);

  const flagOverrides =
    flags.decisionProviderOverride !== undefined || flags.webSearchProviderOverride !== undefined
      ? {
          ...(flags.decisionProviderOverride !== undefined
            ? { decisionProviderOverride: flags.decisionProviderOverride }
            : {}),
          ...(flags.webSearchProviderOverride !== undefined
            ? { webSearchProviderOverride: flags.webSearchProviderOverride }
            : {}),
        }
      : undefined;

  const ports = flagOverrides
    ? deps.createPipelinePorts(llmConfig.override, flagOverrides)
    : deps.createPipelinePorts(llmConfig.override);

  const runBatch = deps.classifyBatch ?? classifyInvoiceBatch;
  const batch = await runBatch([...params.items], ports, {
    tenantId: params.tenantId,
    countryCode: params.countryCode,
    deepMode: Boolean(params.deepMode) && flags.rgiDeepModeEnabled,
    onProgress: params.onProgress,
  });

  if (batch.lines.length === 0) {
    throw new AuthorizedClassificationError(
      'Live classification pipeline returned no result line.',
      500,
      'EMPTY_PIPELINE_RESULT',
    );
  }

  const queryByLineId = new Map(params.items.map((item) => [item.lineId, item.description]));
  const auditedLines = await Promise.all(
    batch.lines.map(async (line) => {
      const query = params.queryForAudit ?? queryByLineId.get(line.lineId) ?? line.product;
      const auditMeta = await deps.audit.persistLineOutcome({
        tenantId: params.tenantId,
        line,
        query,
        provider: llmConfig.provider,
        userId: params.userId,
        countryCode: params.countryCode,
      });
      return auditMeta ? { ...line, auditMeta } : line;
    }),
  );

  return {
    lines: auditedLines,
    stats: batch.stats,
    provider: llmConfig.provider,
    ...(approvalWorkflowMode ? { approvalWorkflowMode } : {}),
  };
}
