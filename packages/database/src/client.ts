import { PrismaClient } from './generated/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { createTenantClientWithBase, type TenantDbClient } from './tenant-extension';

export {
  createTenantClientWithBase,
  type TenantDbClient,
  type TenantTransactionOptions,
} from './tenant-extension';
export {
  GLOBAL_MODELS,
  isGlobalModel,
  isTenantOrGlobalReadModel,
  isTenantScopedModel,
  TENANT_OR_GLOBAL_READ_MODELS,
  TENANT_SCOPED_MODELS,
} from './tenant-models';

interface PrismaGlobals {
  prisma: PrismaClient | undefined;
}
const globalForPrisma = global as unknown as PrismaGlobals;

export type PrismaLogEvent = 'query' | 'error' | 'warn';

/**
 * Resolves Prisma log levels. Verbose SQL `query` logging is opt-in in development
 * via `PRISMA_LOG_QUERIES=1` to avoid high dev terminal/memory overhead.
 */
export function resolvePrismaLogEvents(
  env: Record<string, string | undefined> = process.env,
): PrismaLogEvent[] {
  if (env.NODE_ENV !== 'development') return ['error'];
  const raw = env.PRISMA_LOG_QUERIES?.trim().toLowerCase();
  const logQueries = raw === '1' || raw === 'true';
  return logQueries ? ['query', 'error', 'warn'] : ['error', 'warn'];
}

const LOG_EVENTS: PrismaLogEvent[] = resolvePrismaLogEvents();

function createDisabledPrismaProxy(): PrismaClient {
  const writeBlocked = (model: unknown, method: unknown): never => {
    throw new Error(
      `[Prisma] DATABASE_URL is not set — blocked ${String(model)}.${String(method)} write. Configure DATABASE_URL for @tariffos/database.`,
    );
  };
  const proxy = new Proxy({} as PrismaClient, {
    get: (_target, prop) => {
      if (prop === '$connect' || prop === '$disconnect') return () => Promise.resolve();
      if (prop === '$transaction') {
        return async () => {
          throw new Error(
            '[Prisma] DATABASE_URL is not set — blocked $transaction. Configure DATABASE_URL for @tariffos/database.',
          );
        };
      }
      if (prop === '$extends') return () => proxy;
      if (typeof prop === 'symbol') return undefined;
      return new Proxy(
        {},
        {
          get: (_m, method) => {
            if (typeof method === 'symbol') return undefined;
            if (method === 'findMany') return async () => [];
            if (method === 'findFirst' || method === 'findUnique') return async () => null;
            if (method === 'count') return async () => 0;
            if (method === 'aggregate') return async () => ({ _sum: {}, _avg: {}, _count: {} });
            if (method === 'groupBy') return async () => [];
            if (
              method === 'create' ||
              method === 'createMany' ||
              method === 'upsert' ||
              method === 'update' ||
              method === 'updateMany' ||
              method === 'delete' ||
              method === 'deleteMany' ||
              method === 'executeRaw' ||
              method === '$executeRaw'
            ) {
              return async () => writeBlocked(prop, method);
            }
            return async () => null;
          },
        },
      );
    },
  });
  return proxy;
}

export function initializePrisma(): PrismaClient {
  if (globalForPrisma.prisma) return globalForPrisma.prisma;
  if (!process.env.DATABASE_URL && process.env.NEXT_PHASE) {
    return new Proxy({} as PrismaClient, { get: () => () => Promise.resolve() });
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    if (!process.env.VITEST && process.env.NODE_ENV !== 'test') {
      console.warn('⚠️ [Prisma] DATABASE_URL is not set. Reads return empty; writes throw.');
    }
    return createDisabledPrismaProxy();
  }

  try {
    const maxPool = Number(process.env.PG_POOL_MAX ?? (process.env.VERCEL ? 5 : 10));
    const pool = new pg.Pool({
      connectionString: url,
      max: Number.isFinite(maxPool) && maxPool > 0 ? maxPool : 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    const adapter = new PrismaPg(pool);
    const client = new (PrismaClient as unknown as new (opts: Record<string, unknown>) => PrismaClient)({
      adapter,
      log: LOG_EVENTS,
    });
    if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = client;
    return client;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('accelerateUrl')) {
      console.warn('⚠️ [Prisma] Running in Edge environment without Database Adapter. Prisma disabled.');
    } else {
      console.warn('⚠️ [Prisma] Database unavailable. Prisma safely disabled.');
    }
    const client = new (PrismaClient as unknown as new (opts: Record<string, unknown>) => PrismaClient)({
      log: LOG_EVENTS,
    });
    if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = client;
    return client;
  }
}

/**
 * @deprecated Use `db.forTenant(tenantId)` for tenant-scoped queries or `db.forSystem()` for system/global queries.
 */
export const prisma = initializePrisma();

/** Explicit tenant vs. system database factories for defense-in-depth RLS. */
export const db = {
  /** Tenant-scoped client enforcing ORM `tenantId` predicates + Postgres RLS. */
  forTenant: (tenantId: string): TenantDbClient => createTenantClientWithBase(prisma, tenantId),
  /** Restricted system client for global catalogs, migrations, BCV sync, and auth webhooks. */
  forSystem: (): PrismaClient => prisma,
};

/** Returns a tenant-isolated Prisma client (delegates to `db.forTenant`). */
export function getTenantClient(tenantId: string): TenantDbClient {
  return db.forTenant(tenantId);
}

export const getPrismaClient = getTenantClient;
export const getUnscopedSystemPrisma = (): PrismaClient => db.forSystem();
