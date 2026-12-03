import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  nationalTariffFindFirst: vi.fn(),
  permitFindMany: vi.fn(),
  exemptionFindFirst: vi.fn(),
}));

vi.mock('@tariffos/database', () => ({
  prisma: {
    nationalTariff: { findFirst: mocks.nationalTariffFindFirst },
    hsPermitRequirement: { findMany: mocks.permitFindMany },
    tariffExemptionRule: { findFirst: mocks.exemptionFindFirst },
  },
}));

import { verifyHsCodeAgainstPrisma } from '../prisma-ports/prisma-tariff-verify.js';

const SAMPLE_ROW = {
  hsCode: '8471301990',
  description: 'Las demás máquinas automáticas para tratamiento de datos',
  adValorem: 12,
  iva: 16,
  legalNotes: null,
  customsFee: 1,
  isBK: false,
  isBIT: true,
};

describe('verifyHsCodeAgainstPrisma', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.permitFindMany.mockResolvedValue([]);
    mocks.exemptionFindFirst.mockResolvedValue(null);
  });

  it('retries once on transient database connection errors and returns the verified record', async () => {
    mocks.nationalTariffFindFirst
      .mockRejectedValueOnce(new Error("Can't reach database server at aws-0-us-west-2.pooler.supabase.com"))
      .mockResolvedValueOnce(SAMPLE_ROW);

    const record = await verifyHsCodeAgainstPrisma('VE', ['8471301990', '8471.30.19.90'], {
      retryDelayMs: 0,
    });

    expect(mocks.nationalTariffFindFirst).toHaveBeenCalledTimes(2);
    expect(record?.hsCode).toBe('8471301990');
    expect(record?.adValoremRate).toBe(12);
    expect(record?.isBIT).toBe(true);
  });

  it('retries once on Connection terminated due to connection timeout and P1001/P1017 errors', async () => {
    const p1017 = Object.assign(new Error('Server has closed the connection.'), { code: 'P1017' });
    mocks.nationalTariffFindFirst
      .mockRejectedValueOnce(p1017)
      .mockResolvedValueOnce(SAMPLE_ROW);

    const record = await verifyHsCodeAgainstPrisma('VE', ['8471301990'], { retryDelayMs: 0 });

    expect(mocks.nationalTariffFindFirst).toHaveBeenCalledTimes(2);
    expect(record?.hsCode).toBe('8471301990');
  });

  it('does not retry on non-transient errors and rethrows immediately', async () => {
    mocks.nationalTariffFindFirst.mockRejectedValueOnce(new Error('Invalid where clause argument'));

    await expect(
      verifyHsCodeAgainstPrisma('VE', ['8471301990'], { retryDelayMs: 0 }),
    ).rejects.toThrow('Invalid where clause argument');
    expect(mocks.nationalTariffFindFirst).toHaveBeenCalledTimes(1);
  });
});
