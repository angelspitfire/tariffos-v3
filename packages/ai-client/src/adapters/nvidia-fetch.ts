export const NEMOTRON_MODEL_PREFIX = /^nvidia\/nemotron/i;

function withPatchedJsonBody(
  baseFetch: typeof fetch | undefined,
  patch: (url: string, parsed: Record<string, unknown>) => boolean,
): typeof fetch {
  return async (input, init) => {
    const targetFetch = baseFetch ?? globalThis.fetch;
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (typeof init?.body === 'string') {
      try {
        const parsed = JSON.parse(init.body) as Record<string, unknown>;
        if (patch(url, parsed)) {
          return targetFetch(input, { ...init, body: JSON.stringify(parsed) });
        }
      } catch {
        // Fall through with original request if body is not JSON.
      }
    }
    return targetFetch(input, init);
  };
}

/**
 * Transport-level fetch wrapper for NVIDIA Build (NIM):
 * - Injects `input_type` ("query" | "passage") on `/embeddings` requests.
 * - Injects `chat_template_kwargs.enable_thinking = false` on `/chat/completions`
 *   unless explicitly overridden, preventing unbounded thinking stalls.
 */
export function createNvidiaTransportFetch(baseFetch?: typeof fetch): typeof fetch {
  return withPatchedJsonBody(baseFetch, (url, parsed) => {
    if (url.includes('/embeddings') && !parsed.input_type) {
      parsed.input_type = 'query';
      return true;
    }
    if (url.includes('/chat/completions') && parsed.chat_template_kwargs === undefined) {
      parsed.chat_template_kwargs = { enable_thinking: false };
      return true;
    }
    return false;
  });
}

/**
 * Transport-level fetch wrapper for OpenRouter:
 * Disables verbose reasoning tokens by default for Nemotron slugs on `/chat/completions`.
 */
export function createOpenRouterTransportFetch(baseFetch?: typeof fetch): typeof fetch {
  return withPatchedJsonBody(baseFetch, (url, parsed) => {
    if (
      url.includes('/chat/completions') &&
      typeof parsed.model === 'string' &&
      NEMOTRON_MODEL_PREFIX.test(parsed.model) &&
      parsed.reasoning === undefined
    ) {
      parsed.reasoning = { enabled: false };
      return true;
    }
    return false;
  });
}
