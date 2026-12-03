import { describe, expect, it, vi } from 'vitest';
import { resolvePrismaLogEvents } from '../client';
import {
  createTenantClientWithBase,
  MAX_CACHED_TENANT_CLIENTS,
} from '../tenant-extension';

function createFakeBase() {
  return {
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({})),
    $extends: vi.fn((ext: { client: Record<string, unknown> }) => ({ ...ext.client })),
  };
}

describe('Prisma memory & logging optimizations', () => {
  it('reuses cached TenantDbClient per base and normalized tenantId', () => {
    const fakeBase = createFakeBase();
    const first = createTenantClientWithBase(fakeBase as never, 'tenant-a');
    const second = createTenantClientWithBase(fakeBase as never, '  tenant-a  ');
    const other = createTenantClientWithBase(fakeBase as never, 'tenant-b');

    expect(first).toBe(second);
    expect(first).not.toBe(other);
    expect(fakeBase.$extends).toHaveBeenCalledTimes(2);
  });

  it('evicts the least-recently-used TenantDbClient once cache exceeds MAX_CACHED_TENANT_CLIENTS', () => {
    const fakeBase = createFakeBase();
    const first = createTenantClientWithBase(fakeBase as never, 'tenant-0');

    for (let i = 1; i <= MAX_CACHED_TENANT_CLIENTS; i += 1) {
      createTenantClientWithBase(fakeBase as never, `tenant-${i}`);
    }

    const recreatedFirst = createTenantClientWithBase(fakeBase as never, 'tenant-0');
    expect(recreatedFirst).not.toBe(first);
    expect(fakeBase.$extends).toHaveBeenCalledTimes(MAX_CACHED_TENANT_CLIENTS + 2);
  });

  it('omits verbose SQL query logging in development unless PRISMA_LOG_QUERIES is enabled', () => {
    expect(resolvePrismaLogEvents({ NODE_ENV: 'development' })).toEqual(['error', 'warn']);
    expect(resolvePrismaLogEvents({ NODE_ENV: 'development', PRISMA_LOG_QUERIES: '1' })).toEqual([
      'query',
      'error',
      'warn',
    ]);
    expect(resolvePrismaLogEvents({ NODE_ENV: 'development', PRISMA_LOG_QUERIES: 'true' })).toEqual([
      'query',
      'error',
      'warn',
    ]);
    expect(resolvePrismaLogEvents({ NODE_ENV: 'production', PRISMA_LOG_QUERIES: '1' })).toEqual([
      'error',
    ]);
  });
});
