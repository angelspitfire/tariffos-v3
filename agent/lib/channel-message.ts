import type { SessionAuthContext } from "eve/context";

export interface MinimalEveMessageContext {
  readonly eve: {
    readonly caller: SessionAuthContext | null;
    readonly clientContext?: unknown;
  };
}

/**
 * Projects inbound Eve channel requests into session auth, propagating
 * turn-scoped safety flags (such as `webEnrichmentEnabled: false`) into
 * `auth.attributes` so tools can enforce them in code rather than prompt-only.
 */
export function projectEveChannelMessage(ctx: MinimalEveMessageContext): {
  readonly auth: SessionAuthContext | null;
} {
  const caller = ctx.eve.caller;
  if (!caller) {
    return { auth: null };
  }

  const clientCtx = ctx.eve.clientContext;
  const webEnrichmentDisabled =
    typeof clientCtx === "object" &&
    clientCtx !== null &&
    !Array.isArray(clientCtx) &&
    (clientCtx as Record<string, unknown>).webEnrichmentEnabled === false;

  if (!webEnrichmentDisabled) {
    return { auth: caller };
  }

  return {
    auth: {
      ...caller,
      attributes: {
        ...(caller.attributes ?? {}),
        webEnrichmentEnabled: 'false',
      },
    },
  };
}
