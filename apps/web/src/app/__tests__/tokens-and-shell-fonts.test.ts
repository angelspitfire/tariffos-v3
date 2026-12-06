import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('tokens.css and WorkspaceSplitShell font & warning tokens', () => {
  it('removes undefined --font-jakarta, maps .haforis-landing to DM Sans, defines --color-warning, and removes haforis-landing from WorkspaceSplitShell', () => {
    const tokensCss = readFileSync(resolve(process.cwd(), 'src/app/tokens.css'), 'utf8');
    expect(tokensCss).not.toContain('--font-jakarta');

    const landingMatch = tokensCss.match(/\.haforis-landing\s*\{([^}]*)\}/);
    expect(landingMatch).not.toBeNull();
    expect(landingMatch?.[1]).toContain('var(--font-dm-sans)');

    expect(tokensCss).toMatch(/@theme\s+static\s*\{[\s\S]*--color-warning\s*:/);
    expect(tokensCss).toMatch(/\.dark\s*\{[\s\S]*--color-warning\s*:/);

    const shellSource = readFileSync(
      resolve(process.cwd(), 'src/components/workspace/templates/WorkspaceSplitShell.tsx'),
      'utf8',
    );
    expect(shellSource).not.toContain('haforis-landing');
  });
});
