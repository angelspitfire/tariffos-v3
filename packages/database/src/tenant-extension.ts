import { AsyncLocalStorage } from 'node:async_hooks';
import type { Prisma, PrismaClient } from './generated/client';
import { isTenantScopedModel } from './tenant-models';

type JsonArgs = Record<string, unknown>;

interface TenantTxContext {
  tenantId: string;
  tx: Prisma.TransactionClient;
}

const tenantTxStorage = new AsyncLocalStorage<TenantTxContext>();

const WHERE_SCOPED_OPS = new Set<string>([
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'updateMany',
  'deleteMany',
]);

const MAX_TENANT_ID_LENGTH = 128;
const VALID_TENANT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function injectTenantArgs(
  model: string | undefined,
  operation: string,
  rawArgs: unknown,
  tenantId: string,
): JsonArgs {
  const nextArgs: JsonArgs =
    rawArgs && typeof rawArgs === 'object' ? { ...(rawArgs as JsonArgs) } : {};

  if (!isTenantScopedModel(model)) return nextArgs;

  if (WHERE_SCOPED_OPS.has(operation)) {
    nextArgs.where = nextArgs.where
      ? { AND: [nextArgs.where, { tenantId }] }
      : { tenantId };
    return nextArgs;
  }

  if (operation === 'create') {
    const data = nextArgs.data && typeof nextArgs.data === 'object' ? (nextArgs.data as JsonArgs) : {};
    nextArgs.data = { ...data, tenantId };
    return nextArgs;
  }

  if (operation === 'createMany' || operation === 'createManyAndReturn') {
    if (Array.isArray(nextArgs.data)) {
      nextArgs.data = nextArgs.data.map((row) =>
        row && typeof row === 'object' ? { ...(row as JsonArgs), tenantId } : { tenantId },
      );
    } else if (nextArgs.data && typeof nextArgs.data === 'object') {
      nextArgs.data = { ...(nextArgs.data as JsonArgs), tenantId };
    }
    return nextArgs;
  }

  if (operation === 'upsert') {
    const createData =
      nextArgs.create && typeof nextArgs.create === 'object' ? (nextArgs.create as JsonArgs) : {};
    const updateData =
      nextArgs.update && typeof nextArgs.update === 'object' ? (nextArgs.update as JsonArgs) : {};
    nextArgs.create = { ...createData, tenantId };
    nextArgs.update = { ...updateData, tenantId };
  }

  return nextArgs;
}

async function applyRlsContext(tx: Prisma.TransactionClient, tenantId: string): Promise<void> {
  await tx.$executeRaw`SET LOCAL ROLE tariffos_app`;
  await tx.$executeRaw`SELECT set_config('app.current_tenant', ${tenantId}, true)`;
}

function dispatchOnTx(
  tx: Prisma.TransactionClient,
  model: string | undefined,
  operation: string,
  nextArgs: JsonArgs,
  fallback: (args: JsonArgs) => Promise<unknown>,
): Promise<unknown> {
  if (!model) return fallback(nextArgs);
  const delegateKey = model.charAt(0).toLowerCase() + model.slice(1);
  const txRecord = tx as unknown as Record<string, unknown>;
  const delegate = txRecord[delegateKey];
  if (delegate && typeof delegate === 'object') {
    const fn = (delegate as Record<string, unknown>)[operation];
    if (typeof fn === 'function') {
      return (fn as (args: JsonArgs) => Promise<unknown>).call(delegate, nextArgs);
    }
  }
  return fallback(nextArgs);
}

async function runInTenantTx<T>(
  base: PrismaClient,
  tenantId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const active = tenantTxStorage.getStore();
  if (active && active.tenantId === tenantId) {
    return fn(active.tx);
  }
  return base.$transaction(async (tx) => {
    await applyRlsContext(tx, tenantId);
    return tenantTxStorage.run({ tenantId, tx }, () => fn(tx));
  });
}

/**
 * Builds a tenant-isolated Prisma client on top of `base`:
 * - Capa 1 (ORM): injects `tenantId` on tenant-scoped reads/writes.
 * - Capa 2 (DB/RLS): runs inside a transaction with `SET LOCAL ROLE tariffos_app`
 *   and `set_config('app.current_tenant', tenantId, true)`.
 */
export function createTenantClientWithBase(base: PrismaClient, tenantId: string) {
  if (!tenantId || !tenantId.trim()) {
    throw new Error('[@tariffos/database] tenantId must be a non-empty string.');
  }
  const normalizedTenantId = tenantId.trim();
  if (
    normalizedTenantId.length > MAX_TENANT_ID_LENGTH ||
    !VALID_TENANT_ID_RE.test(normalizedTenantId)
  ) {
    throw new Error('[@tariffos/database] tenantId contains invalid characters.');
  }

  return base.$extends({
    name: 'tariffos-tenant-isolation',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const nextArgs = injectTenantArgs(model, operation, args, normalizedTenantId);
          return runInTenantTx(base, normalizedTenantId, (tx) =>
            dispatchOnTx(tx, model, operation, nextArgs, query),
          );
        },
      },
    },
    client: {
      /** Executes a raw SQL / pgvector query inside the tenant's RLS transaction. */
      async $tenantQueryRaw<T = unknown>(sql: Prisma.Sql): Promise<T> {
        return runInTenantTx(base, normalizedTenantId, (tx) => tx.$queryRaw<T>(sql));
      },

      /** Runs an interactive multi-step transaction under the tenant's RLS context. */
      async $tenantTransaction<T>(
        fn: (tx: Prisma.TransactionClient) => Promise<T>,
      ): Promise<T> {
        return runInTenantTx(base, normalizedTenantId, fn);
      },
    },
  });
}

export type TenantDbClient = ReturnType<typeof createTenantClientWithBase>;
