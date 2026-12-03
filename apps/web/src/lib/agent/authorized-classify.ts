import {
  AuthorizedClassificationError,
  classifyInvoiceBatch,
  executeAuthorizedClassification,
  type ExecuteAuthorizedClassificationParams,
  type ExecuteAuthorizedClassificationResult,
  type InvoiceItemInput,
} from '@tariffos/agent';
import type { ClassificationLinePayload, StreamProgressEvent } from '@tariffos/shared-types';
import { getActiveLlmRuntimeConfig, toRgiLlmRuntimeOverride } from '../admin/llm-settings';
import { isSuperAdminUser } from '../admin/super-admin';
import { resolvePipelineFlags, toPipelinePortFlagOverrides } from '../flags/pipeline-flags';
import {
  checkTenantQuota,
  formatQuotaErrorResponse,
  persistClassificationOutcome,
} from './cloud-session';
import { createPrismaPipelinePorts } from './prisma-ports';

export { AuthorizedClassificationError };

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

function buildAuthorizedDeps() {
  return {
    quota: {
      isSuperAdmin: ({ userId }: { userId?: string | null }) => isSuperAdminUser({ userId }),
      checkQuota: async (
        tenantId: string,
        options: { requestedCount: number; isBatch: boolean },
      ) => {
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
      resolveFlags: async ({
        tenantId,
        userId,
        countryCode,
      }: {
        tenantId: string;
        userId?: string;
        countryCode: string;
      }) => {
        const resolved = await resolvePipelineFlags({
          tenant: { id: tenantId },
          ...(userId ? { user: { id: userId } } : {}),
          country: { code: countryCode },
        });
        const portOverrides = toPipelinePortFlagOverrides(resolved);
        return {
          rgiDeepModeEnabled: resolved.rgiDeepModeEnabled,
          ...portOverrides,
        };
      },
    },
    createPipelinePorts: createPrismaPipelinePorts,
    audit: {
      persistLineOutcome: ({
        tenantId,
        line,
        query,
        provider,
        userId,
        countryCode,
      }: {
        tenantId: string;
        line: ClassificationLinePayload;
        query: string;
        provider: string;
        userId?: string;
        countryCode: string;
      }) =>
        persistClassificationOutcome(tenantId, line, query, provider, {
          userId,
          countryCode,
        }),
    },
    classifyBatch: classifyInvoiceBatch,
  };
}

/**
 * Single cloud classification batch seam in `apps/web`, delegating to `@tariffos/agent`
 * `executeAuthorizedClassification` with local `@/lib/*` ports for Vite testability.
 */
export async function runAuthorizedClassificationBatch(
  params: ExecuteAuthorizedClassificationParams,
): Promise<ExecuteAuthorizedClassificationResult> {
  return executeAuthorizedClassification(params, buildAuthorizedDeps());
}

/** Single-item convenience wrapper over `runAuthorizedClassificationBatch`. */
export async function runAuthorizedClassificationLine(
  params: RunAuthorizedClassificationParams,
): Promise<RunAuthorizedClassificationResult> {
  const result = await runAuthorizedClassificationBatch({
    tenantId: params.tenantId,
    userId: params.userId,
    isSuperAdmin: params.isSuperAdmin,
    countryCode: params.countryCode,
    items: [params.item],
    isBatch: false,
    queryForAudit: params.queryForAudit,
    deepMode: params.deepMode,
    onProgress: params.onProgress,
  });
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
