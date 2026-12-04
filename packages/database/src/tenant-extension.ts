import { AsyncLocalStorage } from 'node:async_hooks';
import type { Prisma, PrismaClient } from './generated/client';
import { isTenantOrGlobalReadModel, isTenantScopedModel } from './tenant-models';

type JsonArgs = Record<string, unknown>;

export interface TenantTransactionOptions {
  maxWait?: number;
  timeout?: number;
}

interface TenantTxContext {
  tenantId: string;
  tx: Prisma.TransactionClient;
}

const tenantTxStorage = new AsyncLocalStorage<TenantTxContext>();

const READ_WHERE_SCOPED_OPS = new Set<string>([
  'findFirst', 'findFirstOrThrow', 'findMany', 'count', 'aggregate', 'groupBy',
]);
const WRITE_WHERE_SCOPED_OPS = new Set<string>(['updateMany', 'deleteMany']);
const MAX_TENANT_ID_LENGTH = 128;
const VALID_TENANT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
export const MAX_CACHED_TENANT_CLIENTS = 64;
const DEFAULT_TENANT_TX_OPTIONS: TenantTransactionOptions = {
  maxWait: 10_000,
  timeout: 15_000,
};

const asRecord = (val: unknown): JsonArgs =>
  val && typeof val === 'object' ? (val as JsonArgs) : {};

function blockUnscopedRawSql(methodName: string): () => never {
  return () => {
    throw new Error(
      `[@tariffos/database] Unscoped ${methodName} is blocked on TenantDbClient; use $tenantQueryRaw, $tenantExecuteRaw, or $tenantTransaction instead.`,
    );
  };
}

const BLOCKED_RAW_SQL_HANDLERS = new Map<string | symbol, () => never>(
  ['$queryRaw', '$queryRawUnsafe', '$executeRaw', '$executeRawUnsafe'].map((name) => [
    name,
    blockUnscopedRawSql(name),
  ]),
);

function injectTenantArgs(model: string | undefined, operation: string, rawArgs: unknown, tenantId: string): JsonArgs {
  const nextArgs: JsonArgs = { ...asRecord(rawArgs) };
  if (!isTenantScopedModel(model)) return nextArgs;

  if (READ_WHERE_SCOPED_OPS.has(operation)) {
    const scope = isTenantOrGlobalReadModel(model) ? { tenantId: { in: [tenantId, 'GLOBAL'] } } : { tenantId };
    nextArgs.where = nextArgs.where ? { AND: [nextArgs.where, scope] } : scope;
    return nextArgs;
  }
  if (WRITE_WHERE_SCOPED_OPS.has(operation)) {
    nextArgs.where = nextArgs.where ? { AND: [nextArgs.where, { tenantId }] } : { tenantId };
    return nextArgs;
  }
  if (operation === 'create') {
    nextArgs.data = { ...asRecord(nextArgs.data), tenantId };
    return nextArgs;
  }
  if (operation === 'createMany' || operation === 'createManyAndReturn') {
    nextArgs.data = Array.isArray(nextArgs.data)
      ? nextArgs.data.map((row) => ({ ...asRecord(row), tenantId }))
      : { ...asRecord(nextArgs.data), tenantId };
    return nextArgs;
  }
  if (operation === 'upsert') {
    nextArgs.create = { ...asRecord(nextArgs.create), tenantId };
    nextArgs.update = { ...asRecord(nextArgs.update), tenantId };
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
  options?: TenantTransactionOptions,
): Promise<T> {
  const active = tenantTxStorage.getStore();
  if (active && active.tenantId === tenantId) {
    return fn(active.tx);
  }
  const runCallback = async (tx: Prisma.TransactionClient) => {
    await applyRlsContext(tx, tenantId);
    return tenantTxStorage.run({ tenantId, tx }, () => fn(tx));
  };
  const resolvedOptions: TenantTransactionOptions = {
    ...DEFAULT_TENANT_TX_OPTIONS,
    ...options,
  };
  return base.$transaction(runCallback, resolvedOptions);
}

function buildTenantClient(base: PrismaClient, normalizedTenantId: string) {
  const extended = base.$extends({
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
      async $tenantQueryRaw<T = unknown>(sql: Prisma.Sql): Promise<T> {
        return runInTenantTx(base, normalizedTenantId, (tx) => tx.$queryRaw<T>(sql));
      },
      async $tenantExecuteRaw(sql: Prisma.Sql): Promise<number> {
        return runInTenantTx(base, normalizedTenantId, (tx) => tx.$executeRaw(sql));
      },
      async $tenantTransaction<T>(
        fn: (tx: Prisma.TransactionClient) => Promise<T>,
        options?: TenantTransactionOptions,
      ): Promise<T> {
        return runInTenantTx(base, normalizedTenantId, fn, options);
      },
    },
  });

  return new Proxy(extended, {
    get(target, prop, receiver) {
      const blocked = BLOCKED_RAW_SQL_HANDLERS.get(prop);
      if (blocked) return blocked;
      return Reflect.get(target, prop, receiver);
    },
  });
}

type RawExtendedTenantClient = ReturnType<typeof buildTenantClient>;
const tenantClientCache = new WeakMap<PrismaClient, Map<string, RawExtendedTenantClient>>();

/**
 * Builds (or returns a cached) tenant-isolated Prisma client on top of `base`:
 * - Capa 1 (ORM): injects `tenantId` (plus `'GLOBAL'` for shared read models) on scoped ops.
 * - Capa 2 (DB/RLS): runs inside a transaction with `SET LOCAL ROLE tariffos_app`
 *   and `set_config('app.current_tenant', tenantId, true)`.
 * - Raw SQL: exposes `$tenantQueryRaw` / `$tenantExecuteRaw` / `$tenantTransaction` and blocks unscoped raw SQL.
 */
export function createTenantClientWithBase(base: PrismaClient, tenantId: string): RawExtendedTenantClient {
  if (!tenantId || !tenantId.trim()) {
    throw new Error('[@tariffos/database] tenantId must be a non-empty string.');
  }
  const normalizedTenantId = tenantId.trim();
  if (normalizedTenantId.length > MAX_TENANT_ID_LENGTH || !VALID_TENANT_ID_RE.test(normalizedTenantId)) {
    throw new Error('[@tariffos/database] tenantId contains invalid characters.');
  }
  let baseCache = tenantClientCache.get(base);
  if (!baseCache) {
    baseCache = new Map();
    tenantClientCache.set(base, baseCache);
  }
  const cached = baseCache.get(normalizedTenantId);
  if (cached) {
    baseCache.delete(normalizedTenantId);
    baseCache.set(normalizedTenantId, cached);
    return cached;
  }
  const created = buildTenantClient(base, normalizedTenantId);
  baseCache.set(normalizedTenantId, created);
  if (baseCache.size > MAX_CACHED_TENANT_CLIENTS) {
    const oldestKey = baseCache.keys().next().value;
    if (oldestKey !== undefined) baseCache.delete(oldestKey);
  }
  return created;
}

export type TenantDbClient = Omit<
  RawExtendedTenantClient,
  '$queryRaw' | '$queryRawUnsafe' | '$executeRaw' | '$executeRawUnsafe'
>;
