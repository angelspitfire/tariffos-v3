import { describe, it, expect, vi } from 'vitest';
import {
  GLOBAL_MODELS,
  isGlobalModel,
  isTenantScopedModel,
  TENANT_SCOPED_MODELS,
} from '../tenant-models';
import { createTenantClientWithBase, db } from '../client';

describe('tenant-models', () => {
  it('identifies tenant-scoped models with required tenantId', () => {
    expect(isTenantScopedModel('ClassificationSession')).toBe(true);
    expect(isTenantScopedModel('ProductMaster')).toBe(true);
    expect(isTenantScopedModel('BatchJob')).toBe(true);
    expect(isTenantScopedModel('Filing')).toBe(true);
    expect(isTenantScopedModel('DecisionArtifact')).toBe(true);
    expect(TENANT_SCOPED_MODELS.has('Payment')).toBe(true);
  });

  it('excludes global and non-tenant-scoped models via explicit GLOBAL_MODELS registry', () => {
    expect(isTenantScopedModel('NationalTariff')).toBe(false);
    expect(isTenantScopedModel('LegalKnowledgeChunk')).toBe(false);
    expect(isTenantScopedModel('Country')).toBe(false);
    expect(isTenantScopedModel('Tenant')).toBe(false);
    expect(isTenantScopedModel('AdminAuditLog')).toBe(false);
    expect(isTenantScopedModel(undefined)).toBe(false);
    expect(GLOBAL_MODELS.has('NationalTariff')).toBe(true);
    expect(GLOBAL_MODELS.has('LegalKnowledgeChunk')).toBe(true);
    expect(GLOBAL_MODELS.has('ExchangeRate')).toBe(true);
    expect(isGlobalModel('Country')).toBe(true);
    expect(isGlobalModel('ProductMaster')).toBe(false);
  });
});

describe('db.forTenant / db.forSystem', () => {
  it('exposes explicit forTenant and forSystem factories', () => {
    expect(typeof db.forTenant).toBe('function');
    expect(typeof db.forSystem).toBe('function');
  });

  it('rejects empty or whitespace tenantId', () => {
    expect(() => db.forTenant('')).toThrow('tenantId must be a non-empty string');
    expect(() => db.forTenant('   ')).toThrow('tenantId must be a non-empty string');
  });

  it('injects tenantId in Capa 1 and runs SET LOCAL ROLE + set_config in Capa 2', async () => {
    const executedRaw: string[] = [];
    const capturedArgs: Array<{ model: string; operation: string; args: Record<string, unknown> }> = [];

    const fakeTx = {
      $executeRawUnsafe: vi.fn(async (sql: string) => {
        executedRaw.push(sql);
        return 0;
      }),
      $executeRaw: vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
        executedRaw.push(strings.join('?') + JSON.stringify(values));
        return 0;
      }),
      $queryRaw: vi.fn(async () => [{ id: 'row-1' }]),
    };

    const fakeBase = {
      $transaction: vi.fn(async (fn: (tx: typeof fakeTx) => Promise<unknown>) => fn(fakeTx)),
      $extends: vi.fn((ext: {
        query: {
          $allModels: {
            $allOperations: (ctx: {
              model?: string;
              operation: string;
              args: Record<string, unknown>;
              query: (a: Record<string, unknown>) => Promise<unknown>;
            }) => Promise<unknown>;
          };
        };
        client: Record<string, (...a: unknown[]) => Promise<unknown>>;
      }) => {
        const runOp = ext.query.$allModels.$allOperations;
        return {
          productMaster: {
            findMany: (args: Record<string, unknown> = {}) =>
              runOp({
                model: 'ProductMaster',
                operation: 'findMany',
                args,
                query: async (nextArgs) => {
                  capturedArgs.push({ model: 'ProductMaster', operation: 'findMany', args: nextArgs });
                  return [];
                },
              }),
            create: (args: Record<string, unknown>) =>
              runOp({
                model: 'ProductMaster',
                operation: 'create',
                args,
                query: async (nextArgs) => {
                  capturedArgs.push({ model: 'ProductMaster', operation: 'create', args: nextArgs });
                  return { id: 'pm-1' };
                },
              }),
            update: (args: Record<string, unknown>) =>
              runOp({
                model: 'ProductMaster',
                operation: 'update',
                args,
                query: async (nextArgs) => {
                  capturedArgs.push({ model: 'ProductMaster', operation: 'update', args: nextArgs });
                  return { id: 'pm-1' };
                },
              }),
          },
          nationalTariff: {
            findMany: (args: Record<string, unknown> = {}) =>
              runOp({
                model: 'NationalTariff',
                operation: 'findMany',
                args,
                query: async (nextArgs) => {
                  capturedArgs.push({ model: 'NationalTariff', operation: 'findMany', args: nextArgs });
                  return [];
                },
              }),
          },
          ...ext.client,
        };
      }),
    };

    const tenantDb = createTenantClientWithBase(fakeBase as never, 'tenant-123') as unknown as {
      productMaster: {
        findMany: (a?: Record<string, unknown>) => Promise<unknown[]>;
        create: (a: Record<string, unknown>) => Promise<unknown>;
        update: (a: Record<string, unknown>) => Promise<unknown>;
      };
      nationalTariff: {
        findMany: (a?: Record<string, unknown>) => Promise<unknown[]>;
      };
      $tenantQueryRaw: <T = unknown>(q: unknown) => Promise<T>;
    };

    await tenantDb.productMaster.findMany({ where: { hsCode: '8517120000' } });
    await tenantDb.productMaster.create({ data: { description: 'Router' } });
    await tenantDb.productMaster.update({ where: { id: 'pm-1' }, data: { hsCode: '8517620000' } });
    await tenantDb.nationalTariff.findMany({ where: { countryCode: 'VE' } });
    const rawRows = await tenantDb.$tenantQueryRaw<Array<{ id: string }>>({ sql: 'SELECT 1' });

    expect(capturedArgs[0]?.args.where).toEqual({
      AND: [{ hsCode: '8517120000' }, { tenantId: 'tenant-123' }],
    });
    expect(capturedArgs[1]?.args.data).toEqual({
      description: 'Router',
      tenantId: 'tenant-123',
    });
    // update uses WhereUniqueInput in Prisma 7; Capa 2 RLS enforces tenant isolation
    expect(capturedArgs[2]?.args.where).toEqual({ id: 'pm-1' });
    expect(capturedArgs[3]?.args.where).toEqual({ countryCode: 'VE' });
    expect(rawRows).toEqual([{ id: 'row-1' }]);
    expect(executedRaw.some((s) => s.includes('tariffos_app'))).toBe(true);
    expect(executedRaw.some((s) => s.includes('app.current_tenant') && s.includes('tenant-123'))).toBe(true);
  });

  it('dispatches model queries onto the active RLS transaction client instead of root query()', async () => {
    const txFindMany = vi.fn(async (args: Record<string, unknown>) => [{ id: 'tx-row', args }]);
    const rootQuerySpy = vi.fn(async () => [{ id: 'leaked-root-row' }]);

    const fakeTx = {
      $executeRaw: vi.fn(async () => 0),
      $queryRaw: vi.fn(async () => []),
      payment: {
        findMany: txFindMany,
      },
    };

    const fakeBase = {
      $transaction: vi.fn(async (fn: (tx: typeof fakeTx) => Promise<unknown>) => fn(fakeTx)),
      $extends: vi.fn((ext: {
        query: {
          $allModels: {
            $allOperations: (ctx: {
              model?: string;
              operation: string;
              args: Record<string, unknown>;
              query: (a: Record<string, unknown>) => Promise<unknown>;
            }) => Promise<unknown>;
          };
        };
      }) => ({
        payment: {
          findMany: (args: Record<string, unknown> = {}) =>
            ext.query.$allModels.$allOperations({
              model: 'Payment',
              operation: 'findMany',
              args,
              query: rootQuerySpy,
            }),
        },
      })),
    };

    const tenantDb = createTenantClientWithBase(fakeBase as never, 'tenant-abc') as unknown as {
      payment: { findMany: (a?: Record<string, unknown>) => Promise<unknown[]> };
    };

    const rows = await tenantDb.payment.findMany({ take: 10 });
    expect(txFindMany).toHaveBeenCalledWith({ take: 10, where: { tenantId: 'tenant-abc' } });
    expect(rootQuerySpy).not.toHaveBeenCalled();
    expect(rows).toHaveLength(1);
  });
});
