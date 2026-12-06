import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkAtomicDesignInversions,
  checkDuplicateCssTokens,
  checkForbiddenRawDialogs,
  checkMachineLocalPaths,
  checkRepoHygiene,
} from '../repo-guardrails.mjs';

describe('checkRepoHygiene', () => {
  it('flags tracked build/runtime artifacts and JS source files under src/', () => {
    const issues = checkRepoHygiene([
      'apps/web/.next/server/app.js',
      'packages/agent/src/legacy.js',
      'packages/database/src/generated/client.js',
      'scripts/check.mjs',
      'apps/web/src/lib/ok.ts',
    ]);

    assert.equal(issues.length, 2);
    assert.equal(issues[0]?.code, 'tracked_artifact');
    assert.equal(issues[1]?.code, 'forbidden_js_source');
  });
});

describe('checkForbiddenRawDialogs', () => {
  it('flags raw role="dialog" or aria-modal outside WorkspaceDialogShell.tsx', () => {
    const issues = checkForbiddenRawDialogs([
      {
        file: 'apps/web/src/components/workspace/atoms/WorkspaceDialogShell.tsx',
        content: '<div role="dialog" aria-modal="true" />',
      },
      {
        file: 'apps/web/src/components/admin/organisms/AdminModal.tsx',
        content: '<div role="dialog" aria-modal="true" />',
      },
      {
        file: 'apps/web/src/components/admin/organisms/AdminModal.test.tsx',
        content: '<div role="dialog" />',
      },
    ]);

    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.code, 'forbidden_raw_dialog');
    assert.match(issues[0]?.file ?? '', /AdminModal\.tsx$/);
  });
});

describe('checkDuplicateCssTokens', () => {
  it('flags duplicate custom properties in the same block but allows separate blocks', () => {
    const css = `
      :root {
        --bg-primary: #fff;
        --bg-primary: #000;
      }
      .dark {
        --bg-primary: #111;
      }
    `;
    const issues = checkDuplicateCssTokens('tokens.css', css);
    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.code, 'duplicate_css_token');
  });
});

describe('checkAtomicDesignInversions', () => {
  it('flags molecules importing organisms/templates and atoms importing molecules/organisms/templates', () => {
    const issues = checkAtomicDesignInversions([
      {
        file: 'apps/web/src/components/workspace/molecules/BadMolecule.tsx',
        content: "import { Header } from '../organisms/Header';",
      },
      {
        file: 'apps/web/src/components/workspace/atoms/BadAtom.tsx',
        content: "import { ChipRow } from '../molecules/ChipRow';",
      },
      {
        file: 'apps/web/src/components/workspace/organisms/GoodOrganism.tsx',
        content: "import { ChipRow } from '../molecules/ChipRow';",
      },
      {
        file: 'apps/web/src/components/workspace/molecules/GoodMolecule.tsx',
        content: "import { Badge } from '../atoms/Badge';",
      },
    ]);

    assert.equal(issues.length, 2);
    assert.ok(issues.every((i) => i.code === 'atomic_design_inversion'));
    assert.match(issues[0]?.file ?? '', /BadMolecule\.tsx$/);
    assert.match(issues[1]?.file ?? '', /BadAtom\.tsx$/);
  });
});

describe('checkMachineLocalPaths', () => {
  it('flags hardcoded local user paths and brain artifact paths', () => {
    const issues = checkMachineLocalPaths([
      {
        file: 'apps/web/e2e/test.spec.ts',
        content: "const p = '/Users/alice/Desktop/file.pdf';",
      },
      {
        file: 'apps/web/e2e/ok.spec.ts',
        content: "const p = testInfo.outputPath('file.pdf');",
      },
    ]);

    assert.equal(issues.length, 1);
    assert.equal(issues[0]?.code, 'hardcoded_local_path');
  });
});
