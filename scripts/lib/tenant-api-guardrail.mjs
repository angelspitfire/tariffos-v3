import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ALLOWED_FOR_SYSTEM_USER_API_FILES = new Set([
  'apps/web/src/app/api/onboarding/route.ts',
  'apps/web/src/app/api/leads/route.ts',
  'apps/web/src/app/api/workspace/profile/route.ts',
]);

const FOR_SYSTEM_CALL_RE = /\bforSystem\s*\(/;

/**
 * Flags `db.forSystem()` usage inside non-admin, non-test user API routes under `apps/web/src/app/api/**`
 * except for the explicit narrow allowlist of pre-tenant/user-scoped routes.
 *
 * @param {Array<{ file: string, content: string }>} entries
 * @returns {Array<{ level: 'error', code: 'forbidden_for_system', file: string, message: string }>}
 */
export function checkForbiddenForSystemInUserApiRoutes(entries) {
  const issues = [];
  for (const entry of entries) {
    const file = entry.file.replaceAll('\\', '/');
    if (
      !file.startsWith('apps/web/src/app/api/') ||
      file.startsWith('apps/web/src/app/api/admin/') ||
      /\.(?:test|spec)\.(?:ts|tsx)$/.test(file) ||
      file.includes('/__tests__/') ||
      ALLOWED_FOR_SYSTEM_USER_API_FILES.has(file)
    ) {
      continue;
    }
    if (FOR_SYSTEM_CALL_RE.test(entry.content)) {
      issues.push({
        level: 'error',
        code: 'forbidden_for_system',
        file,
        message: `${file}: db.forSystem() is forbidden in user API routes; use db.forTenant(tenantId).`,
      });
    }
  }
  return issues;
}

/**
 * Walks `apps/web/src/app/api` and verifies no user API route bypasses tenant isolation via `db.forSystem()`.
 *
 * @param {string} rootDir
 */
export function runTenantApiGuardrails(rootDir) {
  const apiDir = join(rootDir, 'apps', 'web', 'src', 'app', 'api');
  if (!existsSync(apiDir)) return [];

  const entries = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(?:ts|tsx)$/.test(full)) {
        entries.push({
          file: full.slice(rootDir.length + 1),
          content: readFileSync(full, 'utf8'),
        });
      }
    }
  };
  walk(apiDir);
  return checkForbiddenForSystemInUserApiRoutes(entries);
}
