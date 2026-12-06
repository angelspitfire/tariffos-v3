import path from 'node:path';

export const DETERMINISTIC_EXCLUDED_SPECS = new Set([
  'live-eve-smoke.spec.ts',
  'prod-readonly.spec.ts',
]);

const UNIT_TEST_RE = /\.(test|spec)\.[cm]?[jt]sx?$|\/__(tests|mocks)__\//;
const RUN_ALL_RE = /^apps\/web\/(?:e2e\/fixtures\/|playwright\.config\.ts$|next\.config\.)/;

const AFFECTED_RULES = [
  [
    /^apps\/web\/src\/(?:components\/workspace|lib\/workspace)\/.*(?:CanvasTabBar|CanvasArtifact|WorkspaceCanvas|CanvasContextual|Dossier|Rgi|Calculator|ChangeTimeline|canvas-artifacts|canvas-tabs|canvas-streaming|duty)/,
    ['e2e/canvas-multi-tabs.spec.ts', 'e2e/canvas-streaming.spec.ts', 'e2e/canvas-workflows.spec.ts'],
  ],
  [
    /^apps\/web\/src\/(?:components\/workspace|lib\/workspace)\/.*(?:Batch|batch-triage|batch-job|batch-manifest)/,
    ['e2e/batch-triage-keyboard.spec.ts'],
  ],
  [
    /^apps\/web\/src\/(?:components\/workspace|lib\/workspace)\/.*(?:ThreadHistory|Sidebar|BackgroundTask|active-task-pool|use-eve|thread-meta|WorkspaceMobilePane|WorkspaceHeader48)/,
    ['e2e/background-live-tasks.spec.ts', 'e2e/mobile-viewport.spec.ts', 'e2e/workspace-phase2-friction.spec.ts'],
  ],
  [
    /^apps\/web\/src\/(?:components\/workspace|lib\/workspace)\/.*(?:ProcessHub|ProcessRow|ProcessBoard|ProcessKpi|Team|SkuCatalog|WorkspaceSettings|WorkspaceDialogShell|thread-process-meta|ClientRef)/,
    [
      'e2e/modals-and-overlays.spec.ts',
      'e2e/process-hub.spec.ts',
      'e2e/team-collaboration.spec.ts',
      'e2e/workspace-phase2-friction.spec.ts',
    ],
  ],
  [
    /^apps\/web\/src\/(?:components\/workspace|lib\/workspace)\/.*(?:ContextSource|AgentSteps|Verdict|SealProposal|ThreadInline|WorkspaceEmpty|EveMessage|EveThread|context-sources|seal-state|inline-actions)/,
    ['e2e/seal-from-thread.spec.ts', 'e2e/workspace-phase3-rhythm.spec.ts'],
  ],
  [
    /^apps\/web\/src\/(?:components\/funnel\/|app\/(?:page\.tsx|\[country\]\/page\.tsx|planes\/))/,
    ['e2e/public-funnel.spec.ts'],
  ],
  [
    /^apps\/web\/src\/(?:app\/(?:login|onboarding|auth)\/|components\/funnel\/.*(?:Login|Onboarding)|lib\/funnel\/|lib\/supabase\/route-gate|proxy\.ts$)/,
    ['e2e/auth-routing.spec.ts'],
  ],
  [
    /^apps\/web\/src\/app\/(?:tokens\.css|globals\.css|layout\.tsx)$/,
    ['e2e/mobile-viewport.spec.ts', 'e2e/modals-and-overlays.spec.ts', 'e2e/public-funnel.spec.ts'],
  ],
];

const WORKSPACE_FALLBACK_RE = /^apps\/web\/src\/(?:components\/workspace|lib\/workspace|app\/app)\//;

export function resolveAffectedE2ESpecs(changedFiles, options = {}) {
  const existingSpecs = options.existingSpecs ? new Set(options.existingSpecs) : null;
  const specs = new Set();
  let runAll = false;

  for (const rawFile of changedFiles) {
    const file = rawFile.replaceAll('\\', '/').trim();
    if (!file) continue;

    if (RUN_ALL_RE.test(file)) {
      runAll = true;
      continue;
    }

    const directMatch = /^apps\/web\/e2e\/([^/]+\.spec\.ts)$/.exec(file);
    if (directMatch) {
      const base = path.posix.basename(directMatch[1]);
      if (!DETERMINISTIC_EXCLUDED_SPECS.has(base)) specs.add(`e2e/${base}`);
      continue;
    }

    if (UNIT_TEST_RE.test(file) || !file.startsWith('apps/web/src/')) continue;

    let matched = false;
    for (const [pattern, mapped] of AFFECTED_RULES) {
      if (!pattern.test(file)) continue;
      matched = true;
      for (const spec of mapped) specs.add(spec);
    }

    if (!matched && WORKSPACE_FALLBACK_RE.test(file)) {
      specs.add('e2e/workspace-phase2-friction.spec.ts');
      specs.add('e2e/workspace-phase3-rhythm.spec.ts');
    }
  }

  const filtered = [...specs]
    .filter((spec) => !existingSpecs || existingSpecs.has(spec))
    .sort();

  return { specs: runAll ? [] : filtered, runAll };
}
