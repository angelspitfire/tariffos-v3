import type { PipelinePorts } from '@tariffos/agent';

const NEMOTRON_TO_OPENROUTER_FREE = new Map<string, string>([
  ['nvidia/nemotron-3.5-super-vl-120b-a12b', 'nvidia/nemotron-3.5-super-vl:free'],
  ['nvidia/nemotron-3-ultra-550b-a55b', 'nvidia/nemotron-3-ultra-550b-a55b:free'],
  ['nvidia/nemotron-3.5-lightning', 'nvidia/nemotron-3.5-lightning:free'],
]);

const HTTP_UNAUTHORIZED = 401;
const HTTP_PAYMENT_REQUIRED = 402;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR_MIN = 500;
const RATE_LIMIT_MSG_PATTERN = /\b429\b|too many requests|rate.?limit/i;
const QUOTA_MSG_PATTERN = /\b402\b|insufficient credits|free.?limit/i;
const PERMANENT_FALLBACK_MSG_PATTERN = /\b(?:401|403|404)\b|unauthorized|forbidden|not found/i;
const FALLBACK_MSG_PATTERN = /AI_APICallError|timeout|timed out|abort|ECONNRESET|ETIMEDOUT|502|503|504/i;

export function resolveOpenRouterFreeModel(modelId: string): string {
  const trimmed = modelId.trim();
  if (trimmed.endsWith(':free')) return trimmed;
  return NEMOTRON_TO_OPENROUTER_FREE.get(trimmed) ?? `${trimmed}:free`;
}

function inspectErrorTree(
  err: unknown,
  predicate: (rec: Record<string, unknown>) => boolean,
  visited = new Set<unknown>(),
): boolean {
  if (err === null || err === undefined || typeof err !== 'object') {
    return typeof err === 'string' && predicate({ message: err });
  }
  if (visited.has(err)) return false;
  visited.add(err);
  const rec = err as Record<string, unknown>;
  if (predicate(rec)) return true;
  if (inspectErrorTree(rec.response, predicate, visited)) return true;
  if (inspectErrorTree(rec.lastError, predicate, visited)) return true;
  if (inspectErrorTree(rec.cause, predicate, visited)) return true;
  return false;
}

export function isRateLimitError(err: unknown): boolean {
  return inspectErrorTree(err, (rec) => {
    if (rec.statusCode === HTTP_TOO_MANY_REQUESTS || rec.status === HTTP_TOO_MANY_REQUESTS) {
      return true;
    }
    return typeof rec.message === 'string' && RATE_LIMIT_MSG_PATTERN.test(rec.message);
  });
}

function isDisablingFallbackError(err: unknown): boolean {
  if (isRateLimitError(err)) return true;
  return inspectErrorTree(err, (rec) => {
    const code = typeof rec.statusCode === 'number' ? rec.statusCode : rec.status;
    if (
      code === HTTP_PAYMENT_REQUIRED ||
      code === HTTP_UNAUTHORIZED ||
      code === HTTP_FORBIDDEN ||
      code === HTTP_NOT_FOUND
    ) {
      return true;
    }
    return (
      typeof rec.message === 'string' &&
      (QUOTA_MSG_PATTERN.test(rec.message) || PERMANENT_FALLBACK_MSG_PATTERN.test(rec.message))
    );
  });
}

function isFallbackEligibleError(err: unknown): boolean {
  if (isRateLimitError(err)) return true;
  return inspectErrorTree(err, (rec) => {
    const code = typeof rec.statusCode === 'number' ? rec.statusCode : rec.status;
    if (typeof code === 'number' && code >= HTTP_SERVER_ERROR_MIN) return true;
    if (rec.name === 'AI_APICallError' || rec.name === 'APICallError') return true;
    return typeof rec.message === 'string' && FALLBACK_MSG_PATTERN.test(rec.message);
  });
}

export interface EvalFallbackStats {
  fallbackSuccesses: number;
  fallbackExhausted: boolean;
}

export function createEvalFallbackPorts(
  primary: PipelinePorts,
  fallback: PipelinePorts,
  freeModelLabel: string,
): { ports: PipelinePorts; getStats: () => EvalFallbackStats } {
  let fallbackSuccesses = 0;
  let fallbackExhausted = false;

  async function invokeWithFallback<T>(
    opLabel: string,
    callPrimary: () => Promise<T>,
    callFallback?: () => Promise<T>,
  ): Promise<T> {
    try {
      return await callPrimary();
    } catch (primaryErr: unknown) {
      if (!callFallback || fallbackExhausted || !isFallbackEligibleError(primaryErr)) {
        throw primaryErr;
      }
      try {
        const result = await callFallback();
        fallbackSuccesses += 1;
        process.stderr.write(`[FALLBACK->OpenRouter] ${opLabel} usando ${freeModelLabel}\n`);
        return result;
      } catch (fallbackErr: unknown) {
        const reason = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
        if (isDisablingFallbackError(fallbackErr)) {
          fallbackExhausted = true;
          process.stderr.write(
            `[FALLBACK-ERROR] OpenRouter ${freeModelLabel} deshabilitado (${reason}); volviendo solo a NVIDIA\n`,
          );
        } else {
          process.stderr.write(
            `[FALLBACK-ERROR] OpenRouter ${freeModelLabel} falló en ${opLabel}: ${reason}\n`,
          );
        }
        throw primaryErr;
      }
    }
  }

  return {
    getStats: () => ({ fallbackSuccesses, fallbackExhausted }),
    ports: {
      ...primary,
      runRgiReasoning: (input) =>
        invokeWithFallback(
          input.item.lineId,
          () => primary.runRgiReasoning(input),
          () => fallback.runRgiReasoning(input),
        ),
      ...(primary.rewriteQueryForTariff && fallback.rewriteQueryForTariff
        ? {
            rewriteQueryForTariff: (input) =>
              invokeWithFallback(
                `rewrite:${input.description.slice(0, 24)}`,
                () => primary.rewriteQueryForTariff!(input),
                () => fallback.rewriteQueryForTariff!(input),
              ),
          }
        : {}),
    },
  };
}

export interface EvalPortConfigOptions {
  provider: 'default' | 'openrouter-free';
  retrievalOnly: boolean;
  fallbackOpenRouter: boolean;
  baseModel: string;
  deepModel: string;
  openRouterApiKey?: string;
}

export function configureEvalPipelinePorts(
  createPorts: (override?: { provider: 'openrouter'; model: string; deepModel?: string }) => PipelinePorts,
  options: EvalPortConfigOptions,
): {
  ports: PipelinePorts;
  initialModelUsed?: string;
  getFallbackStats: () => EvalFallbackStats;
} {
  const freeModel = resolveOpenRouterFreeModel(options.baseModel);
  const freeDeepModel = resolveOpenRouterFreeModel(options.deepModel);
  if (options.provider === 'openrouter-free') {
    return {
      ports: createPorts({ provider: 'openrouter', model: freeModel, deepModel: freeDeepModel }),
      initialModelUsed: freeModel,
      getFallbackStats: () => ({ fallbackSuccesses: 0, fallbackExhausted: false }),
    };
  }
  const primary = createPorts();
  if (options.retrievalOnly || !options.fallbackOpenRouter || !options.openRouterApiKey?.trim()) {
    return {
      ports: primary,
      getFallbackStats: () => ({ fallbackSuccesses: 0, fallbackExhausted: false }),
    };
  }
  const fallback = createPorts({ provider: 'openrouter', model: freeModel, deepModel: freeDeepModel });
  const tracked = createEvalFallbackPorts(primary, fallback, freeModel);
  return { ports: tracked.ports, getFallbackStats: tracked.getStats };
}
