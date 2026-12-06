#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { resolveAffectedE2ESpecs } from './lib/e2e-affected.mjs';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const SKIP_BUILD = args.includes('--skip-build');
const REUSE_SERVER = args.includes('--reuse-server');

function readFlag(name) {
  const idx = args.indexOf(name);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  const pref = args.find((a) => a.startsWith(`${name}=`));
  return pref ? pref.slice(name.length + 1) : null;
}

function resolveDiffBase() {
  const explicit = readFlag('--base');
  if (explicit) return explicit;
  if (process.env.GITHUB_BASE_REF) return `origin/${process.env.GITHUB_BASE_REF}`;
  for (const candidate of ['origin/main', 'main']) {
    try {
      execFileSync('git', ['rev-parse', '--verify', candidate], { stdio: 'ignore' });
      return candidate;
    } catch {
      /* try next */
    }
  }
  return 'HEAD';
}

function getChangedFiles() {
  const base = resolveDiffBase();
  let tracked = '';
  try {
    tracked = execFileSync('git', ['diff', '--name-only', '--diff-filter=ACMR', base], { encoding: 'utf8' });
  } catch {
    tracked = execFileSync('git', ['diff', '--name-only', '--diff-filter=ACMR', 'HEAD'], { encoding: 'utf8' });
  }
  const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { encoding: 'utf8' });
  return [
    ...new Set(
      [...tracked.split('\n'), ...untracked.split('\n')]
        .map((f) => f.trim())
        .filter((f) => Boolean(f) && existsSync(f)),
    ),
  ];
}

const e2eDir = path.join(process.cwd(), 'apps/web/e2e');
const existingSpecs = readdirSync(e2eDir)
  .filter((f) => f.endsWith('.spec.ts'))
  .map((f) => `e2e/${f}`);

const { specs, runAll } = resolveAffectedE2ESpecs(getChangedFiles(), { existingSpecs });

if (!runAll && specs.length === 0) {
  console.log('No deterministic Playwright E2E specs affected.');
  process.exit(0);
}

console.log(
  runAll
    ? 'Playwright E2E affected: all deterministic specs (shared fixture or config changed)'
    : `Playwright E2E affected (${specs.length}): ${specs.join(', ')}`,
);

if (DRY_RUN) process.exit(0);

const project = readFlag('--project');
const playwrightArgs = [
  '--filter',
  'web',
  'exec',
  'playwright',
  'test',
  '--grep-invert',
  '@live|@prod-readonly',
  ...(project ? ['--project', project] : []),
  ...(runAll ? [] : specs),
];

const env = {
  ...process.env,
  ...(SKIP_BUILD ? { PLAYWRIGHT_SKIP_BUILD: '1' } : {}),
  ...(REUSE_SERVER ? { PLAYWRIGHT_REUSE_SERVER: '1' } : {}),
};

const res = spawnSync('pnpm', playwrightArgs, { stdio: 'inherit', env });
process.exit(res.status ?? 1);
