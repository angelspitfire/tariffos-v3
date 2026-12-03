import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  checkAtomicDesignInversions,
  checkDuplicateCssTokens,
  checkForbiddenRawDialogs,
  checkMachineLocalPaths,
  checkRepoHygiene,
} from '../../../../../scripts/lib/repo-guardrails.mjs';
import { checkAdminBoundaryGuardrails } from '../../../../../scripts/lib/admin-boundary-guardrail.mjs';

describe('repo-guardrails', () => {
  it('flags .next-check, .next-e2e, playwright-report, and test-results as forbidden tracked artifacts', () => {
    const issues = checkRepoHygiene([
      'apps/web/src/app/page.tsx',
      'apps/web/.next-check/server/app.js',
      'apps/web/.next-e2e/build-manifest.json',
      'apps/web/playwright-report/index.html',
      'apps/web/test-results/run.zip',
    ]);

    expect(issues.map((i) => i.code)).toEqual([
      'tracked_artifact',
      'tracked_artifact',
      'tracked_artifact',
      'tracked_artifact',
    ]);
  });

  it('rejects raw role="dialog" or aria-modal in workspace components outside WorkspaceDialogShell.tsx', () => {
    const ok = checkForbiddenRawDialogs([
      {
        file: 'apps/web/src/components/workspace/atoms/WorkspaceDialogShell.tsx',
        content: '<div role="dialog" aria-modal="true" />',
      },
      {
        file: 'apps/web/src/components/workspace/organisms/SkuCatalogModal.test.tsx',
        content: 'expect(screen.getByRole("dialog")).toBeInTheDocument(); // role="dialog"',
      },
    ]);
    expect(ok).toEqual([]);

    const bad = checkForbiddenRawDialogs([
      {
        file: 'apps/web/src/components/workspace/organisms/RogueModal.tsx',
        content: '<div role="dialog" aria-modal="true">Oops</div>',
      },
    ]);
    expect(bad).toHaveLength(1);
    expect(bad[0]?.code).toBe('forbidden_raw_dialog');
  });

  it('detects duplicate CSS custom properties inside the same block while allowing dark/@media overrides', () => {
    const tokensCss = readFileSync(
      resolve(process.cwd(), 'src/app/tokens.css'),
      'utf8',
    );
    expect(checkDuplicateCssTokens('apps/web/src/app/tokens.css', tokensCss)).toEqual([]);

    const validOverrides = `
      :root { --accent-brand: blue; --gutter: 64px; }
      .dark { --accent-brand: skyblue; }
      @media (max-width: 60rem) { :root { --gutter: 24px; } }
    `;
    expect(checkDuplicateCssTokens('valid.css', validOverrides)).toEqual([]);

    const duplicated = `
      /* --surface-app ignored in comment */
      :root {
        --surface-app: white;
        --ink-primary: black;
        /* --surface-app: gray; */
        --surface-app: offwhite;
      }
    `;
    const issues = checkDuplicateCssTokens('dup.css', duplicated);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.code).toBe('duplicate_css_token');
    expect(issues[0]?.message).toContain('--surface-app');
  });

  it('rejects hardcoded machine-local or brain artifact paths in source and E2E tests', () => {
    const ok = checkMachineLocalPaths([
      {
        file: 'apps/web/e2e/canvas-streaming.spec.ts',
        content: "await page.screenshot({ path: testInfo.outputPath('shot.png') });",
      },
      {
        file: 'apps/web/src/lib/api.ts',
        content: "const url = 'https://example.com/Users/profile';",
      },
    ]);
    expect(ok).toEqual([]);

    const macPath = ['/', 'Users', '/alice/project/shot.png'].join('');
    const linuxPath = ['/', 'home', '/runner/work/shot.png'].join('');
    const brainPath = ['.', 'gemini', '/antigravity/brain/1234/shot.png'].join('');

    const bad = checkMachineLocalPaths([
      {
        file: 'apps/web/e2e/bad-mac.spec.ts',
        content: `const DIR = '${macPath}';`,
      },
      {
        file: 'apps/web/e2e/bad-linux.spec.ts',
        content: `const DIR = "${linuxPath}";`,
      },
      {
        file: 'apps/web/e2e/bad-brain.spec.ts',
        content: `const DIR = \`/tmp/${brainPath}\`;`,
      },
    ]);
    expect(bad).toHaveLength(3);
    expect(bad.every((i) => i.code === 'hardcoded_local_path')).toBe(true);
  });

  it('rejects molecules importing organisms or templates while allowing atoms, molecules, lib, and test files', () => {
    const ok = checkAtomicDesignInversions([
      {
        file: 'apps/web/src/components/workspace/molecules/GoodCard.tsx',
        content: "import { Badge } from '../atoms/Badge';\nimport { Helper } from './Helper';",
      },
      {
        file: 'apps/web/src/components/funnel/molecules/LandingLoopSvg.test.tsx',
        content: "import { LandingLoopHero } from '../organisms/LandingLoopHero';",
      },
    ]);
    expect(ok).toEqual([]);

    const bad = checkAtomicDesignInversions([
      {
        file: 'apps/web/src/components/workspace/molecules/InvertedCard.tsx',
        content: "import { Canvas } from '../organisms/Canvas';\nimport { Shell } from '@/components/workspace/templates/Shell';",
      },
    ]);
    expect(bad).toHaveLength(2);
    expect(bad.every((i) => i.code === 'atomic_design_inversion')).toBe(true);
  });

  it('enforces AdminStore and admin/funnel billing boundaries across admin routes and modules', () => {
    const ok = checkAdminBoundaryGuardrails([
      {
        file: 'apps/web/src/app/api/admin/plans/route.ts',
        content: "import { getAdminStore } from '@/lib/admin/store';",
      },
      {
        file: 'apps/web/src/lib/admin/store/index.ts',
        content: "import { isCloudModeEnabled } from '@/lib/runtime-config';",
      },
      {
        file: 'apps/web/src/lib/admin/store/in-memory/catalog.ts',
        content: "import { getOfflineAdminState } from '@/lib/admin/offline-store';",
      },
    ]);
    expect(ok).toEqual([]);

    const bad = checkAdminBoundaryGuardrails([
      {
        file: 'apps/web/src/app/api/admin/plans/route.ts',
        content: "import { isCloudModeEnabled } from '@/lib/runtime-config';\nimport { getOfflineAdminState } from '@/lib/admin/offline-store';",
      },
      {
        file: 'apps/web/src/components/admin/organisms/AdminBillingQueue.tsx',
        content: "import { createBillingActivationAdapter } from '@/lib/funnel/billing-port';",
      },
    ]);
    expect(bad.map((i) => i.code)).toEqual([
      'admin_route_bypasses_store',
      'admin_route_bypasses_store',
      'admin_funnel_billing_coupling',
    ]);
  });
});
