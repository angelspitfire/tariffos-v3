import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkAdminBoundaryGuardrails } from '../admin-boundary-guardrail.mjs';
import { checkForbiddenForSystemInUserApiRoutes } from '../tenant-api-guardrail.mjs';

describe('checkForbiddenForSystemInUserApiRoutes', () => {
  it('flags db.forSystem() in user API routes outside the allowlist', () => {
    const issues = checkForbiddenForSystemInUserApiRoutes([
      {
        file: 'apps/web/src/app/api/filings/route.ts',
        content: 'const prisma = db.forSystem();',
      },
      {
        file: 'apps/web/src/app/api/onboarding/route.ts',
        content: 'const prisma = db.forSystem();',
      },
      {
        file: 'apps/web/src/app/api/admin/tenants/route.ts',
        content: 'const prisma = db.forSystem();',
      },
    ]);

    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.code, 'forbidden_for_system');
    assert.match(issues[0]?.file ?? '', /filings\/route\.ts$/);
  });
});

describe('checkAdminBoundaryGuardrails', () => {
  it('flags admin routes bypassing AdminStore and admin UI importing funnel billing', () => {
    const issues = checkAdminBoundaryGuardrails([
      {
        file: 'apps/web/src/app/api/admin/billing/route.ts',
        content: 'if (isCloudModeEnabled()) { return null; }',
      },
      {
        file: 'apps/web/src/lib/admin/useAdminBilling.ts',
        content: "import { createOrder } from '@/lib/funnel/billing-port';",
      },
    ]);

    assert.equal(issues.length, 2);
    assert.deepEqual(
      issues.map((i) => i.code).sort(),
      ['admin_funnel_billing_coupling', 'admin_route_bypasses_store'],
    );
  });
});
