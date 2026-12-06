import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DETERMINISTIC_EXCLUDED_SPECS,
  resolveAffectedE2ESpecs,
} from '../e2e-affected.mjs';

describe('resolveAffectedE2ESpecs', () => {
  it('returns empty specs for docs, backend packages, and unit tests', () => {
    const res = resolveAffectedE2ESpecs([
      'docs/competitive/haforis-vs-tariffos-com.md',
      'packages/agent/src/lib/pipeline/duty-engine.ts',
      'apps/web/src/components/workspace/atoms/ContextSourcePills.test.tsx',
      'apps/web/src/components/workspace/__tests__/dossier-report-canvas.test.tsx',
    ]);
    assert.deepEqual(res, { specs: [], runAll: false });
  });

  it('maps CanvasTabBar, ThreadHistoryRow, ContextSourcePills, BatchToolbarExtras, and ProcessHubToolbar to relevant specs', () => {
    assert.deepEqual(
      resolveAffectedE2ESpecs(['apps/web/src/components/workspace/molecules/CanvasTabBar.tsx']),
      {
        specs: [
          'e2e/canvas-multi-tabs.spec.ts',
          'e2e/canvas-streaming.spec.ts',
          'e2e/canvas-workflows.spec.ts',
        ],
        runAll: false,
      },
    );

    assert.deepEqual(
      resolveAffectedE2ESpecs(['apps/web/src/components/workspace/atoms/ThreadHistoryRow.tsx']),
      {
        specs: [
          'e2e/background-live-tasks.spec.ts',
          'e2e/mobile-viewport.spec.ts',
          'e2e/workspace-phase2-friction.spec.ts',
        ],
        runAll: false,
      },
    );

    const pillsRes = resolveAffectedE2ESpecs([
      'apps/web/src/components/workspace/atoms/ContextSourcePills.tsx',
    ]);
    assert.equal(pillsRes.runAll, false);
    assert.ok(pillsRes.specs.includes('e2e/workspace-phase3-rhythm.spec.ts'));

    assert.deepEqual(
      resolveAffectedE2ESpecs(['apps/web/src/components/workspace/molecules/BatchToolbarExtras.tsx']),
      { specs: ['e2e/batch-triage-keyboard.spec.ts'], runAll: false },
    );

    assert.deepEqual(
      resolveAffectedE2ESpecs(['apps/web/src/components/workspace/molecules/ProcessHubToolbar.tsx']),
      {
        specs: [
          'e2e/modals-and-overlays.spec.ts',
          'e2e/process-hub.spec.ts',
          'e2e/team-collaboration.spec.ts',
          'e2e/workspace-phase2-friction.spec.ts',
        ],
        runAll: false,
      },
    );
  });

  it('includes directly edited deterministic E2E specs and excludes @live/@prod-readonly specs', () => {
    assert.equal(DETERMINISTIC_EXCLUDED_SPECS.has('live-eve-smoke.spec.ts'), true);
    assert.equal(DETERMINISTIC_EXCLUDED_SPECS.has('prod-readonly.spec.ts'), true);

    assert.deepEqual(
      resolveAffectedE2ESpecs([
        'apps/web/e2e/seal-from-thread.spec.ts',
        'apps/web/e2e/live-eve-smoke.spec.ts',
        'apps/web/e2e/prod-readonly.spec.ts',
      ]),
      { specs: ['e2e/seal-from-thread.spec.ts'], runAll: false },
    );
  });

  it('flags runAll when shared E2E fixtures or playwright config change', () => {
    assert.deepEqual(
      resolveAffectedE2ESpecs(['apps/web/e2e/fixtures/sse-mocks.ts']),
      { specs: [], runAll: true },
    );
    assert.deepEqual(
      resolveAffectedE2ESpecs(['apps/web/playwright.config.ts']),
      { specs: [], runAll: true },
    );
  });

  it('maps funnel, login, and tokens.css changes appropriately', () => {
    assert.deepEqual(
      resolveAffectedE2ESpecs(['apps/web/src/components/funnel/organisms/LandingFaqFooter.tsx']),
      { specs: ['e2e/public-funnel.spec.ts'], runAll: false },
    );
    assert.deepEqual(
      resolveAffectedE2ESpecs(['apps/web/src/app/login/page.tsx']),
      { specs: ['e2e/auth-routing.spec.ts'], runAll: false },
    );
    const tokensRes = resolveAffectedE2ESpecs(['apps/web/src/app/tokens.css']);
    assert.equal(tokensRes.runAll, false);
    assert.ok(tokensRes.specs.includes('e2e/public-funnel.spec.ts'));
    assert.ok(tokensRes.specs.includes('e2e/mobile-viewport.spec.ts'));
  });
});
