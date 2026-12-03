import {
  AuthorizedClassificationError,
  executeAuthorizedClassification,
  type AuthorizedClassificationDeps,
  type ExecuteAuthorizedClassificationParams,
  type ExecuteAuthorizedClassificationResult,
  type InvoiceItemInput,
} from '@tariffos/agent';
import type { ClassificationLinePayload, StreamProgressEvent } from '@tariffos/shared-types';
import { persistClassificationOutcome } from './decision-artifact-audit.js';
import { getActiveLlmRuntimeConfig, toRgiLlmRuntimeOverride } from './llm-runtime-config.js';
import {
  resolveEnvPipelineFlags,
  toPipelinePortFlagOverrides,
} from './pipeline-flags-env.js';
import { createPrismaPipelinePorts } from './prisma-ports/prisma-ports.js';
import {
  checkTenantQuota,
  formatQuotaErrorResponse,
  isSuperAdminUser,
} from './tenant-auth.js';

export interface RunAuthorizedClassificationParams {
  tenantId: string;
  userId?: string;
  isSuperAdmin?: boolean;
  countryCode: string;
  item: InvoiceItemInput;
  queryForAudit: string;
  deepMode?: boolean;
  onProgress?: (event: StreamProgressEvent) => void;
}

export interface RunAuthorizedClassificationResult {
  line: ClassificationLinePayload;
  provider: string;
}

function createDefaultAuthorizedDeps(
  overrides?: Partial<AuthorizedClassificationDeps>,
): AuthorizedClassificationDeps {
  return {
    quota: {
      isSuperAdmin: ({ userId }) => isSuperAdminUser({ userId }),
      checkQuota: async (tenantId, options) => {
        const quota = await checkTenantQuota(tenantId, options);
        if (quota.allowed) return { allowed: true };
        const formatted = formatQuotaErrorResponse(quota.reason, { isBatch: options.isBatch });
        return {
          allowed: false,
          status: formatted.status,
          code: formatted.reason,
          error: formatted.error,
        };
      },
    },
    llmConfig: {
      getActiveConfig: async () => {
        const runtimeLlm = await getActiveLlmRuntimeConfig();
        return {
          provider: runtimeLlm.provider,
          override: toRgiLlmRuntimeOverride(runtimeLlm),
        };
      },
    },
    flags: {
      resolveFlags: async () => {
        const resolved = await resolveEnvPipelineFlags();
        const portOverrides = toPipelinePortFlagOverrides(resolved);
        return {
          rgiDeepModeEnabled: resolved.rgiDeepModeEnabled,
          ...portOverrides,
        };
      },
    },
    createPipelinePorts: (llmOverride, flagOverrides) =>
      flagOverrides
        ? createPrismaPipelinePorts(llmOverride, flagOverrides)
        : createPrismaPipelinePorts(llmOverride),
    audit: {
      persistLineOutcome: ({ tenantId, line, query, provider, userId, countryCode }) =>
        persistClassificationOutcome(tenantId, line, query, provider, {
          userId,
          countryCode,
        }),
    },
    ...overrides,
  };
}

/**
 * Shared runtime entry point enforcing country availability, tenant quota,
 * active LLM runtime override, pipeline flags, and DecisionArtifact/usage persistence
 * across `1..N` invoice items.
 */
export async function runAuthorizedClassificationBatch(
  params: ExecuteAuthorizedClassificationParams,
  overrides?: Partial<AuthorizedClassificationDeps>,
): Promise<ExecuteAuthorizedClassificationResult> {
  return executeAuthorizedClassification(params, createDefaultAuthorizedDeps(overrides));
}

/** Single-item convenience wrapper over `runAuthorizedClassificationBatch`. */
export async function runAuthorizedClassificationLine(
  params: RunAuthorizedClassificationParams,
  overrides?: Partial<AuthorizedClassificationDeps>,
): Promise<RunAuthorizedClassificationResult> {
  const result = await runAuthorizedClassificationBatch(
    {
      tenantId: params.tenantId,
      userId: params.userId,
      isSuperAdmin: params.isSuperAdmin,
      countryCode: params.countryCode,
      items: [params.item],
      isBatch: false,
      queryForAudit: params.queryForAudit,
      deepMode: params.deepMode,
      onProgress: params.onProgress,
    },
    overrides,
  );
  const line = result.lines[0];
  if (!line) {
    throw new AuthorizedClassificationError(
      'Live classification pipeline returned no result line.',
      500,
      'EMPTY_PIPELINE_RESULT',
    );
  }
  return { line, provider: result.provider };
}
