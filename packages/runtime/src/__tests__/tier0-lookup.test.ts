import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const state = { inTransaction: false };
  return {
    state,
    customRuleFindMany: vi.fn(),
    productMasterFindFirst: vi.fn(),
    tenantTransaction: vi.fn(async (fn: () => Promise<unknown>) => {
      state.inTransaction = true;
      try {
        return await fn();
      } finally {
        state.inTransaction = false;
      }
    }),
    searchProductMasterSemantic: vi.fn().mockResolvedValue(null),
  };
});

vi.mock('@tariffos/database', () => ({
  db: {
    forTenant: () => ({
      $tenantTransaction: mocks.tenantTransaction,
      customClassificationRule: { findMany: mocks.customRuleFindMany },
      productMaster: { findFirst: mocks.productMasterFindFirst },
    }),
  },
}));

vi.mock('../prisma-ports/product-master-embedding.js', () => ({
  searchProductMasterSemantic: mocks.searchProductMasterSemantic,
}));

import { findTenantSkuPrecedent } from '../prisma-ports/tier0-lookup.js';

describe('findTenantSkuPrecedent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null for blank input without hitting DB', async () => {
    await expect(findTenantSkuPrecedent('t-1', '   ')).resolves.toBeNull();
    expect(mocks.customRuleFindMany).not.toHaveBeenCalled();
    expect(mocks.productMasterFindFirst).not.toHaveBeenCalled();
  });

  it('prefers tenant custom rule over GLOBAL rule', async () => {
    mocks.customRuleFindMany.mockResolvedValue([
      {
        tenantId: 'GLOBAL',
        inputDescription: 'MacBook Pro 14',
        targetHsCode: '8471.30.90.00',
        confidence: 0.9,
      },
      {
        tenantId: 't-1',
        inputDescription: 'MacBook Pro 14',
        targetHsCode: '8471.30.90.90',
        confidence: 0.99,
      },
    ]);

    const result = await findTenantSkuPrecedent('t-1', 'MacBook Pro 14');

    expect(result).toEqual({
      hsCode: '8471.30.90.90',
      officialDescription: 'MacBook Pro 14',
      confidencePct: 99,
      approvedByBroker: true,
    });
    expect(mocks.productMasterFindFirst).not.toHaveBeenCalled();
  });

  it('falls back to ProductMaster matching either description or metadata.sku', async () => {
    mocks.customRuleFindMany.mockResolvedValue([]);
    mocks.productMasterFindFirst.mockResolvedValue({
      hsCode: '8504.40.90.00',
      description: 'Inversor solar 5kW',
      confidence: 0.96,
    });

    const result = await findTenantSkuPrecedent('t-1', 'INV-5KW-01');

    expect(mocks.productMasterFindFirst).toHaveBeenCalledWith({
      where: {
        tenantId: 't-1',
        OR: [
          { description: { equals: 'INV-5KW-01', mode: 'insensitive' } },
          { metadata: { path: ['sku'], equals: 'INV-5KW-01' } },
        ],
      },
    });
    expect(result).toEqual({
      hsCode: '8504.40.90.00',
      officialDescription: 'Inversor solar 5kW',
      confidencePct: 96,
      approvedByBroker: true,
    });
  });

  it('uses semantic ProductMaster embedding fallback when exact rule and description do not match', async () => {
    mocks.customRuleFindMany.mockResolvedValue([]);
    mocks.productMasterFindFirst.mockResolvedValue(null);
    mocks.searchProductMasterSemantic.mockResolvedValueOnce({
      hsCode: '8471.30.90.90',
      officialDescription: 'Laptop MacBook Pro 14',
      confidencePct: 96,
      approvedByBroker: true,
    });

    const hit = await findTenantSkuPrecedent('t-1', 'Apple MacBook Pro 14 pulgadas');
    expect(mocks.searchProductMasterSemantic).toHaveBeenCalledWith(
      't-1',
      'Apple MacBook Pro 14 pulgadas',
    );
    expect(hit?.hsCode).toBe('8471.30.90.90');
  });

  it("batches rule and ProductMaster lookups inside a single $tenantTransaction without holding it open for semantic search", async () => {
    mocks.customRuleFindMany.mockImplementationOnce(async () => {
      expect(mocks.state.inTransaction).toBe(true);
      return [];
    });
    mocks.productMasterFindFirst.mockImplementationOnce(async () => {
      expect(mocks.state.inTransaction).toBe(true);
      return null;
    });
    mocks.searchProductMasterSemantic.mockImplementationOnce(async () => {
      expect(mocks.state.inTransaction).toBe(false);
      expect(mocks.tenantTransaction).toHaveBeenCalledTimes(1);
      return null;
    });

    await findTenantSkuPrecedent("t-1", "Valve assembly X1");
    expect(mocks.tenantTransaction).toHaveBeenCalledTimes(1);
    expect(mocks.customRuleFindMany).toHaveBeenCalledTimes(1);
    expect(mocks.productMasterFindFirst).toHaveBeenCalledTimes(1);
  });
});
