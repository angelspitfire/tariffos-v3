#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { runAdminBoundaryGuardrails } from './lib/admin-boundary-guardrail.mjs';
import { isDbRelatedPath } from './lib/db-guardrails.mjs';
import { resolveAffectedE2ESpecs } from './lib/e2e-affected.mjs';
import { checkMachineLocalPaths, checkRepoHygiene, runArchitecturalUiGuardrails } from './lib/repo-guardrails.mjs';
import { runTenantApiGuardrails } from './lib/tenant-api-guardrail.mjs';
import { verifyWorkspacePackageOutputs } from './lib/workspace-build-guardrail.mjs';

const QUICK = process.argv.includes('--quick');
const SKIP_REACT = process.argv.includes('--skip-react');
const STATIC_ONLY = process.argv.includes('--static-only');
const WARN_LINES = 200;
const MAX_LINES = 300;

function runStep(label, cmd, args) {
  console.log(`\n==> ${label}`);
  const res = spawnSync(cmd, args, { stdio: 'inherit' });
  return res.status === 0;
}

function resolveDiffBase() {
  const baseFlagIdx = process.argv.indexOf('--base');
  if (baseFlagIdx !== -1 && process.argv[baseFlagIdx + 1]) {
    return process.argv[baseFlagIdx + 1];
  }
  const basePrefixArg = process.argv.find((a) => a.startsWith('--base='));
  if (basePrefixArg) {
    return basePrefixArg.slice('--base='.length);
  }
  if (process.env.GITHUB_BASE_REF) {
    return `origin/${process.env.GITHUB_BASE_REF}...HEAD`;
  }
  return 'HEAD';
}

function getAllChangedFiles() {
  const diffBase = resolveDiffBase();
  try {
    let tracked = '';
    try {
      tracked = execFileSync('git', ['diff', '--name-only', '--diff-filter=ACMR', diffBase], {
        encoding: 'utf8',
      });
    } catch {
      tracked = execFileSync('git', ['diff', '--name-only', '--diff-filter=ACMR', 'HEAD'], {
        encoding: 'utf8',
      });
    }
    const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'], {
      encoding: 'utf8',
    });
    return [
      ...new Set(
        [...tracked.split('\n'), ...untracked.split('\n')]
          .map((f) => f.trim())
          .filter((f) => Boolean(f) && existsSync(f)),
      ),
    ];
  } catch {
    return [];
  }
}

function getGitTrackedFiles() {
  try {
    return execFileSync('git', ['ls-files'], { encoding: 'utf8' })
      .split('\n')
      .map((f) => f.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

const allChangedFiles = getAllChangedFiles();
const changedFiles = allChangedFiles.filter(
  (f) =>
    /\.(ts|tsx)$/.test(f) &&
    !f.includes('/generated/') &&
    !f.includes('/dist/') &&
    !f.includes('/.next/'),
);
const changedDbFiles = allChangedFiles.filter((f) => isDbRelatedPath(f));

let failed = false;

// 1. TypeScript strict check across all workspaces
if (!runStep('1/5 TypeScript (tsc --noEmit)', 'pnpm', ['-r', '--if-present', 'typecheck'])) {
  failed = true;
}

if (
  !runStep('1b/5 TypeScript (agent & scripts)', 'pnpm', [
    '--dir',
    'apps/web',
    'exec',
    'tsc',
    '--noEmit',
    '-p',
    '../../agent/tsconfig.json',
  ]) ||
  !runStep('1b/5 TypeScript (scripts)', 'pnpm', [
    '--dir',
    'apps/web',
    'exec',
    'tsc',
    '--noEmit',
    '-p',
    '../../scripts/tsconfig.json',
  ])
) {
  failed = true;
}

// 2. Oxlint (--type-aware --type-check) across all workspaces, scripts, and E2E specs
const OXLINT_CLEAN_DIRS = [
  'apps/web/src',
  'apps/web/e2e',
  'packages/agent/src',
  'packages/database/src',
  'packages/runtime/src',
  'packages/ai-client/src',
  'packages/shared-types/src',
  'packages/env/src',
  'packages/logger/src',
  'agent',
  'scripts',
];
if (
  !runStep('2/5 Oxlint (--type-aware --type-check)', 'pnpm', [
    'exec',
    'oxlint',
    '--type-aware',
    '--type-check',
    '--quiet',
    ...OXLINT_CLEAN_DIRS,
  ])
) {
  failed = true;
}

const changedWebFiles = changedFiles
  .filter((f) => f.startsWith('apps/web/src/'))
  .map((f) => f.slice('apps/web/'.length));

// 2c. React Doctor audit on apps/web (full mode or --quick when web files changed; skipped with --skip-react / --static-only)
if (SKIP_REACT || STATIC_ONLY) {
  console.log(`\n==> 2c/5 React Doctor (apps/web) [skipped via ${STATIC_ONLY ? '--static-only' : '--skip-react'}]`);
} else if (!QUICK || changedWebFiles.length > 0) {
  if (
    !runStep('2c/5 React Doctor (apps/web)', 'pnpm', [
      'exec',
      'react-doctor',
      'apps/web',
      '-y',
      '--scope',
      'full',
      '--no-supply-chain',
      '--no-telemetry',
      '--blocking',
      'error',
    ])
  ) {
    failed = true;
  }
} else {
  console.log('\n==> 2c/5 React Doctor (apps/web) [skipped in --quick mode: no changed apps/web/src files]');
}

// 3. Module size guardrail on changed/new non-test source files
console.log(`\n==> 3/5 Module size (warn > ${WARN_LINES}, fail > ${MAX_LINES} lines)`);
const nonTestChanged = changedFiles.filter(
  (f) => !/\.test\.tsx?$/.test(f) && !f.includes('/__tests__/') && !f.includes('/__mocks__/'),
);
let sizeClean = true;
for (const file of nonTestChanged) {
  const lines = readFileSync(file, 'utf8').split('\n').length;
  if (lines > MAX_LINES) {
    console.error(`   FAIL: ${file} has ${lines} lines (max ${MAX_LINES}). Split into smaller modules.`);
    failed = true;
    sizeClean = false;
  } else if (lines > WARN_LINES) {
    console.warn(`   WARN: ${file} has ${lines} lines (target <= ${WARN_LINES}).`);
    sizeClean = false;
  }
}
if (sizeClean) {
  console.log('   OK: all changed modules within size target');
}

// 3b. DB static guardrails (runs when DB files changed, or always with --schema in CI)
if (changedDbFiles.length > 0 || process.env.CI) {
  const dbArgs = ['scripts/check-db-static.mjs', ...(process.env.CI ? ['--schema'] : []), ...changedDbFiles];
  if (!runStep('3b/5 DB static guardrails (RLS, policies, indexes)', 'node', dbArgs)) {
    failed = true;
  }
}

// 3c. Repo hygiene guardrail (TS-only source files + no tracked .eve/.next/dist artifacts + no hardcoded local paths)
console.log('\n==> 3c/5 Repo hygiene (TypeScript-only source, no tracked artifacts, no hardcoded local paths)');
const hygieneTargets = [...new Set([...getGitTrackedFiles(), ...allChangedFiles])];
const localPathTargets = hygieneTargets
  .filter(
    (f) =>
      existsSync(f) &&
      /^(?:apps|packages|agent)\/.*\.(?:ts|tsx|mts|cts)$/.test(f) &&
      !f.includes('/generated/'),
  )
  .map((f) => ({ file: f, content: readFileSync(f, 'utf8') }));
const hygieneIssues = [...checkRepoHygiene(hygieneTargets), ...checkMachineLocalPaths(localPathTargets)];
if (hygieneIssues.length > 0) {
  for (const issue of hygieneIssues.slice(0, 20)) {
    console.error(`   FAIL [${issue.code}]: ${issue.message}`);
  }
  if (hygieneIssues.length > 20) {
    console.error(`   ... and ${hygieneIssues.length - 20} more repo hygiene violation(s).`);
  }
  failed = true;
} else {
  console.log(`   OK: ${hygieneTargets.length} tracked/changed files verified (0 JS source files, 0 tracked artifacts, 0 hardcoded local paths)`);
}

// 3d. Architectural UI guardrails (single dialog shell + Atomic Design boundaries + non-duplicate CSS tokens)
console.log('\n==> 3d/5 Architectural UI guardrails (WorkspaceDialogShell + Atomic Design + tokens.css)');
const uiIssues = runArchitecturalUiGuardrails(process.cwd());
if (uiIssues.length > 0) {
  for (const issue of uiIssues.slice(0, 20)) {
    console.error(`   FAIL [${issue.code}]: ${issue.message}`);
  }
  failed = true;
} else {
  console.log('   OK: WorkspaceDialogShell uniqueness, Atomic Design boundaries, & tokens.css custom properties verified');
}

// 3e. Tenant API route guardrail (forSystem forbidden in user API routes)
console.log('\n==> 3e/5 Tenant API guardrail (db.forTenant in user routes)');
const tenantApiIssues = runTenantApiGuardrails(process.cwd());
if (tenantApiIssues.length > 0) {
  for (const issue of tenantApiIssues.slice(0, 20)) {
    console.error(`   FAIL [${issue.code}]: ${issue.message}`);
  }
  failed = true;
} else {
  console.log('   OK: user API routes enforce db.forTenant() isolation');
}

// 3f. Admin boundary guardrail (AdminStore in /api/admin/* + decoupled from funnel billing)
console.log('\n==> 3f/5 Admin boundary guardrail (AdminStore + funnel decoupling)');
const adminBoundaryIssues = runAdminBoundaryGuardrails(process.cwd());
if (adminBoundaryIssues.length > 0) {
  for (const issue of adminBoundaryIssues.slice(0, 20)) {
    console.error(`   FAIL [${issue.code}]: ${issue.message}`);
  }
  failed = true;
} else {
  console.log('   OK: admin API routes use AdminStore and stay decoupled from funnel billing');
}

// 4. Unit tests (related tests per changed workspace in --quick mode, skipped in --static-only mode, full suite otherwise)
const changedHarnessFiles = allChangedFiles.filter((f) => f.startsWith('scripts/'));
if (STATIC_ONLY) {
  console.log('\n==> 4/5 Vitest & Harness Tests [skipped via --static-only]');
} else if (QUICK) {
  const filesByWorkspace = new Map();
  for (const file of changedFiles) {
    const match = /^(apps\/[^/]+|packages\/[^/]+)\/(.+)$/.exec(file);
    if (!match) continue;
    const [, wsDir, relFile] = match;
    if (!existsSync(`${wsDir}/package.json`)) continue;
    const list = filesByWorkspace.get(wsDir) ?? [];
    list.push(relFile);
    filesByWorkspace.set(wsDir, list);
  }
  if (filesByWorkspace.size > 0) {
    for (const [wsDir, relFiles] of filesByWorkspace) {
      if (
        !runStep(`4/5 Vitest (related in ${wsDir})`, 'pnpm', [
          '--dir',
          wsDir,
          'exec',
          'vitest',
          'related',
          '--run',
          '--passWithNoTests',
          ...relFiles,
        ])
      ) {
        failed = true;
      }
    }
  } else {
    console.log('\n==> 4/5 Vitest [skipped in --quick mode: no changed workspace source files]');
  }
  if (changedHarnessFiles.length > 0) {
    if (!runStep('4b/5 Harness unit tests', 'pnpm', ['test:harness'])) {
      failed = true;
    }
  }
} else {
  if (!runStep('4/5 Vitest', 'pnpm', ['-r', '--if-present', 'test'])) {
    failed = true;
  }
  if (!runStep('4b/5 Harness unit tests', 'pnpm', ['test:harness'])) {
    failed = true;
  }
}

// 5. Workspace packages build + output verification (skipped in --quick / --static-only mode)
if (QUICK || STATIC_ONLY) {
  console.log(`\n==> 5/5 Workspace packages build (pnpm build:packages) [skipped in ${STATIC_ONLY ? '--static-only' : '--quick'} mode]`);
} else if (!runStep('5/5 Workspace packages build (pnpm build:packages)', 'pnpm', ['build:packages'])) {
  failed = true;
} else {
  const missingOutputs = verifyWorkspacePackageOutputs(process.cwd());
  if (missingOutputs.length > 0) {
    for (const issue of missingOutputs) {
      console.error(`   FAIL: ${issue.message}`);
    }
    failed = true;
  } else {
    console.log('   OK: all workspace packages produced their declared dist entrypoints');
  }
}

if (failed) {
  console.error('\nMicro-harness: FAIL — fix the errors above.');
  process.exit(1);
}
if (!QUICK && !STATIC_ONLY && !process.env.CI) {
  const { specs, runAll } = resolveAffectedE2ESpecs(allChangedFiles);
  if (runAll || specs.length > 0) {
    const scope = runAll ? 'all deterministic specs' : `${specs.length} spec(s)`;
    console.log(`\nTip: Playwright E2E affected (${scope}) — run before push: pnpm test:e2e:affected`);
  }
}
console.log('\nMicro-harness: PASS');
