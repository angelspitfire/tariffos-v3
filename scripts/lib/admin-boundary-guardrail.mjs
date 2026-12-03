import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ADMIN_ROUTE_RE = /^apps\/web\/src\/app\/api\/admin\/.*\/route\.ts$/;
const ADMIN_UI_OR_LIB_RE = /^apps\/web\/src\/(?:components|lib)\/admin\/.*\.(?:ts|tsx)$/;
const BYPASS_STORE_RE = /\bisCloudModeEnabled\b|@\/lib\/admin\/offline-store\b/;
const FUNNEL_BILLING_RE = /@\/lib\/funnel\/billing-port\b/;

/**
 * Enforces admin architecture boundaries:
 * 1. Admin API routes must delegate through `AdminStore` rather than calling `isCloudModeEnabled` or `offline-store`.
 * 2. Admin UI and library modules must never depend on `funnel/billing-port`.
 *
 * @param {Array<{ file: string, content: string }>} entries
 * @returns {Array<{ level: 'error', code: 'admin_route_bypasses_store' | 'admin_funnel_billing_coupling', file: string, message: string }>}
 */
export function checkAdminBoundaryGuardrails(entries) {
  const issues = [];
  for (const entry of entries) {
    const file = entry.file.replaceAll('\\', '/');
    if (/\.(?:test|spec)\.(?:ts|tsx)$/.test(file) || file.includes('/__tests__/')) continue;

    if (ADMIN_ROUTE_RE.test(file)) {
      const lines = entry.content.split('\n');
      for (let idx = 0; idx < lines.length; idx += 1) {
        if (BYPASS_STORE_RE.test(lines[idx] ?? '')) {
          issues.push({
            level: 'error',
            code: 'admin_route_bypasses_store',
            file,
            message: `${file}:${idx + 1}: admin route must delegate via getAdminStore() instead of calling isCloudModeEnabled or offline-store directly`,
          });
        }
      }
    }

    if (ADMIN_UI_OR_LIB_RE.test(file)) {
      const lines = entry.content.split('\n');
      for (let idx = 0; idx < lines.length; idx += 1) {
        if (FUNNEL_BILLING_RE.test(lines[idx] ?? '')) {
          issues.push({
            level: 'error',
            code: 'admin_funnel_billing_coupling',
            file,
            message: `${file}:${idx + 1}: admin module must not import @/lib/funnel/billing-port (use admin-billing-client.ts)`,
          });
        }
      }
    }
  }
  return issues;
}

/** Walks admin API routes, components, and libs under `apps/web/src` to enforce admin boundaries. */
export function runAdminBoundaryGuardrails(rootDir) {
  const dirs = [
    join(rootDir, 'apps', 'web', 'src', 'app', 'api', 'admin'),
    join(rootDir, 'apps', 'web', 'src', 'components', 'admin'),
    join(rootDir, 'apps', 'web', 'src', 'lib', 'admin'),
  ];
  const entries = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(?:ts|tsx)$/.test(full)) {
        entries.push({ file: full.slice(rootDir.length + 1), content: readFileSync(full, 'utf8') });
      }
    }
  };
  for (const dir of dirs) walk(dir);
  return checkAdminBoundaryGuardrails(entries);
}
