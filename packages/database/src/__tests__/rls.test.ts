import pg from 'pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Prisma } from '../generated/client';
import { db, getTenantClient, prisma } from '../client';

async function isDatabaseReachable(): Promise<boolean> {
  const url = process.env.DATABASE_URL;
  if (!url) return false;

  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 2000 });
  try {
    await client.connect();
    await client.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}

/** Whether the database answers. */
let dbAvailable = false;

describe('Row Level Security (RLS) via tenant pools', () => {
  const tenantA_Id = 'test-tenant-A';
  const tenantB_Id = 'test-tenant-B';
  const suffix = `${Date.now()}`;
  const globalRuleDesc = `__rls_global_rule_${suffix}__`;
  const tenantARuleDesc = `__rls_tenant_a_rule_${suffix}__`;
  const tenantBRuleDesc = `__rls_tenant_b_rule_${suffix}__`;
  let sessionA_Id: string;
  let sessionB_Id: string;

  beforeAll(async () => {
    dbAvailable = await isDatabaseReachable();
    if (!dbAvailable) return;

    await prisma.tenant.upsert({
      where: { id: 'GLOBAL' },
      update: {},
      create: { id: 'GLOBAL', name: 'GLOBAL', billingLimit: 0, isOnboarded: true },
    });
    const tenantA = await prisma.tenant.upsert({
      where: { id: tenantA_Id },
      update: {},
      create: { id: tenantA_Id, name: 'Tenant A', billingLimit: 10, isOnboarded: true },
    });
    const tenantB = await prisma.tenant.upsert({
      where: { id: tenantB_Id },
      update: {},
      create: { id: tenantB_Id, name: 'Tenant B', billingLimit: 10, isOnboarded: true },
    });

    const sessionA = await prisma.classificationSession.create({
      data: { tenantId: tenantA.id, title: 'Session A', status: 'ACTIVE' },
    });
    sessionA_Id = sessionA.id;

    const sessionB = await prisma.classificationSession.create({
      data: { tenantId: tenantB.id, title: 'Session B', status: 'ACTIVE' },
    });
    sessionB_Id = sessionB.id;

    await prisma.customClassificationRule.createMany({
      data: [
        { inputDescription: globalRuleDesc, targetHsCode: '8501.52.10.00', tenantId: 'GLOBAL', confidence: 0.92 },
        { inputDescription: tenantARuleDesc, targetHsCode: '8504.40.90.00', tenantId: tenantA_Id, confidence: 0.99 },
        { inputDescription: tenantBRuleDesc, targetHsCode: '8471.30.90.90', tenantId: tenantB_Id, confidence: 0.97 },
      ],
    });
  });

  afterAll(async () => {
    if (!dbAvailable) return;
    await prisma.customClassificationRule.deleteMany({
      where: { inputDescription: { in: [globalRuleDesc, tenantARuleDesc, tenantBRuleDesc] } },
    });
    await prisma.classificationSession.deleteMany({
      where: { id: { in: [sessionA_Id, sessionB_Id] } },
    });
    await prisma.tenant.deleteMany({
      where: { id: { in: [tenantA_Id, tenantB_Id] } },
    });
  });

  it('applies app.current_tenant on the connection Prisma queries with and blocks unscoped $queryRaw', async () => {
    const offlineOrLiveClient = getTenantClient(tenantA_Id);
    expect(() =>
      (offlineOrLiveClient as unknown as { $queryRaw: (sql: unknown) => unknown }).$queryRaw(
        Prisma.sql`SELECT 1`,
      ),
    ).toThrow(/blocked on TenantDbClient/i);

    if (!dbAvailable) return;
    const [{ g }] = await offlineOrLiveClient.$tenantQueryRaw<{ g: string | null }[]>(Prisma.sql`
      SELECT current_setting('app.current_tenant', true) AS g`);

    expect(g).toBe(tenantA_Id);
  });

  it('Tenant A reads GLOBAL and own CustomClassificationRule rows, never Tenant B, and cannot mutate GLOBAL', async () => {
    if (!dbAvailable) return;
    const tenantAClient = db.forTenant(tenantA_Id);

    const [{ bypass }] = await tenantAClient.$tenantQueryRaw<{ bypass: boolean }[]>(Prisma.sql`
      SELECT rolsuper OR rolbypassrls AS bypass FROM pg_roles WHERE rolname = current_user`);
    if (bypass) {
      console.warn(
        '⚠️ [RLS] connection role bypasses row security; strict isolation cannot be verified on this DATABASE_URL',
      );
      return;
    }

    const sessions = await tenantAClient.classificationSession.findMany();
    expect(sessions.find((s) => s.id === sessionB_Id)).toBeUndefined();
    expect(sessions.some((s) => s.id === sessionA_Id)).toBe(true);

    const visibleRules = await tenantAClient.customClassificationRule.findMany({
      where: {
        isActive: true,
        inputDescription: { in: [globalRuleDesc, tenantARuleDesc, tenantBRuleDesc] },
      },
    });
    expect(visibleRules.map((r) => r.inputDescription).sort()).toEqual(
      [globalRuleDesc, tenantARuleDesc].sort(),
    );

    const updateGlobal = await tenantAClient.customClassificationRule.updateMany({
      where: { inputDescription: globalRuleDesc },
      data: { isActive: false },
    });
    expect(updateGlobal.count).toBe(0);

    const deleteGlobal = await tenantAClient.customClassificationRule.deleteMany({
      where: { inputDescription: globalRuleDesc },
    });
    expect(deleteGlobal.count).toBe(0);

    const stillActive = await prisma.customClassificationRule.findFirst({
      where: { inputDescription: globalRuleDesc, tenantId: 'GLOBAL' },
    });
    expect(stillActive?.isActive).toBe(true);
  });
});
