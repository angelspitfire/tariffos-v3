export interface MinimalSessionAuth {
  readonly current: {
    readonly principalId: string;
    readonly authenticator: string;
  } | null;
}

/**
 * Resolves `tenantId` exclusively from the authenticated Eve session (`ctx.session.auth`),
 * never from LLM tool arguments. Auto-provisions active `super_admin` workspaces uniformly
 * with Next.js cloud routes via `@tariffos/runtime`.
 */
export async function resolveToolTenantId(
  auth: MinimalSessionAuth | undefined,
): Promise<string> {
  const principal = auth?.current ?? null;
  if (!principal) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Unauthorized: authenticated session required');
    }
    return 'eve-local-dev';
  }

  if (principal.authenticator === 'local-dev') {
    return 'eve-local-dev';
  }

  const { resolveTenantMembershipForUser } = await import('@tariffos/runtime');
  const resolved = await resolveTenantMembershipForUser({ userId: principal.principalId });
  if (!resolved?.tenantId) {
    throw new Error('Unauthorized: no tenant membership for authenticated user');
  }
  return resolved.tenantId;
}
