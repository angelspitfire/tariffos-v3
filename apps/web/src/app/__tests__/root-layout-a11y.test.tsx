import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/font/google', () => ({
  DM_Sans: vi.fn(() => ({ variable: 'font-dm-sans-var' })),
  Inter: vi.fn(() => ({ variable: 'font-inter-var' })),
  JetBrains_Mono: vi.fn(() => ({ variable: 'font-jetbrains-var' })),
}));

import RootLayout, * as layoutModule from '../layout';

describe('RootLayout & design tokens (Plan 1.1)', () => {
  it('exports viewport.themeColor for both light and dark schemes and metadataBase for canonical/hreflang URLs', () => {
    const viewport = (layoutModule as { viewport?: { themeColor?: Array<{ media: string; color: string }> } }).viewport;
    expect(viewport?.themeColor).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ media: '(prefers-color-scheme: light)', color: '#e6eaf0' }),
        expect.objectContaining({ media: '(prefers-color-scheme: dark)', color: '#0b1020' }),
      ]),
    );
    const metadata = (layoutModule as { metadata?: { metadataBase?: URL } }).metadata;
    expect(metadata?.metadataBase?.origin).toBe('https://tariffos.app');
  });

  it('injects Google font CSS variables, renders skip link to #workspace-main, and removes selection:bg-blue-100', () => {
    const html = renderToStaticMarkup(
      <RootLayout>
        <div id="workspace-main">Contenido</div>
      </RootLayout>,
    );
    expect(html).toContain('font-dm-sans-var');
    expect(html).toContain('font-inter-var');
    expect(html).toContain('font-jetbrains-var');
    expect(html).toContain('href="#workspace-main"');
    expect(html).toContain('Saltar al contenido principal');
    expect(html).not.toContain('selection:bg-blue-100');
  });

  it('keeps a single canonical --radius-card scale in globals.css and removes duplicate in tokens.css', () => {
    const tokensCss = readFileSync(resolve(__dirname, '../tokens.css'), 'utf8');
    const globalsCss = readFileSync(resolve(__dirname, '../globals.css'), 'utf8');
    expect(tokensCss).not.toMatch(/--radius-card\s*:/);
    expect(globalsCss).toMatch(/--radius-card:\s*14px/);
    expect(globalsCss).toContain('var(--font-dm-sans)');
    expect(globalsCss).toContain('var(--font-inter)');
    expect(globalsCss).toContain('var(--font-jetbrains)');
  });

  it('guarantees WCAG 2 AA (>= 4.5:1) contrast for --ink-muted and --ink-subtle across light and dark workspace surfaces', () => {
    const tokensCss = readFileSync(resolve(__dirname, '../tokens.css'), 'utf8');
    const parseOklch = (block: string, token: string): [number, number, number] => {
      const m = block.match(new RegExp(`${token}:\\s*oklch\\(([\\d.]+)%\\s+([\\d.]+)\\s+([\\d.]+)\\)`));
      if (!m) throw new Error(`Missing oklch token ${token}`);
      return [Number(m[1]) / 100, Number(m[2]), Number(m[3])];
    };
    const oklchToLum = ([L, C, hDeg]: [number, number, number]) => {
      const h = (hDeg * Math.PI) / 180;
      const a = C * Math.cos(h);
      const b = C * Math.sin(h);
      const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
      const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
      const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
      const lin = (x: number) => Math.max(0, Math.min(1, x));
      const r = lin(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
      const g = lin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
      const bl = lin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const ratio = (c1: [number, number, number], c2: [number, number, number]) => {
      const l1 = oklchToLum(c1);
      const l2 = oklchToLum(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const lightBlock = tokensCss.split('.dark {')[0] ?? '';
    const darkBlock = tokensCss.split('.dark {')[1]?.split('@media print')[0] ?? '';

    for (const [label, block] of [
      ['light', lightBlock],
      ['dark', darkBlock],
    ] as const) {
      const inks = ['--ink-muted', '--ink-subtle'] as const;
      const surfaces = ['--surface-app', '--surface-panel', '--surface-subtle', '--surface-hover'] as const;
      for (const ink of inks) {
        const fg = parseOklch(block, ink);
        for (const surf of surfaces) {
          const bg = parseOklch(block, surf);
          expect(ratio(fg, bg), `${label} ${ink} vs ${surf}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('provides #workspace-main landmarks and noindex robots metadata on login, onboarding, and activate-plan routes', () => {
    const loginPage = readFileSync(resolve(__dirname, '../login/page.tsx'), 'utf8');
    const onboardingPage = readFileSync(resolve(__dirname, '../onboarding/page.tsx'), 'utf8');
    const activatePlanPage = readFileSync(resolve(__dirname, '../activate-plan/page.tsx'), 'utf8');
    const planActivationTemplate = readFileSync(
      resolve(__dirname, '../../components/funnel/templates/PlanActivationTemplate.tsx'),
      'utf8',
    );

    for (const [name, src] of [
      ['login', loginPage],
      ['onboarding', onboardingPage],
      ['activate-plan', activatePlanPage],
    ] as const) {
      expect(src, `${name} metadata`).toMatch(/robots:\s*\{\s*index:\s*false,\s*follow:\s*false\s*\}/);
    }

    expect(loginPage).toContain('<main id="workspace-main"');
    expect(onboardingPage).toContain('<main id="workspace-main"');
    expect(planActivationTemplate).toContain('<main id="workspace-main"');
  });
});
