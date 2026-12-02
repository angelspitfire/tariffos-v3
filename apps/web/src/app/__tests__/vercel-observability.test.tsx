import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/font/google', () => ({
  DM_Sans: vi.fn(() => ({ variable: 'font-dm-sans-var' })),
  Inter: vi.fn(() => ({ variable: 'font-inter-var' })),
  JetBrains_Mono: vi.fn(() => ({ variable: 'font-jetbrains-var' })),
}));

vi.mock('@vercel/analytics/next', () => ({
  Analytics: () => <div data-testid="vercel-analytics" />,
}));

vi.mock('@vercel/speed-insights/next', () => ({
  SpeedInsights: () => <div data-testid="vercel-speed-insights" />,
}));

import RootLayout from '../layout';

describe('RootLayout Vercel observability', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('mounts Vercel Analytics and SpeedInsights when running on Vercel', () => {
    vi.stubEnv('VERCEL', '1');
    const html = renderToStaticMarkup(
      <RootLayout>
        <main id="workspace-main">Contenido</main>
      </RootLayout>,
    );

    expect(html).toContain('data-testid="vercel-analytics"');
    expect(html).toContain('data-testid="vercel-speed-insights"');
  });

  it('omits Vercel Analytics and SpeedInsights outside Vercel to avoid /_vercel/* 404s', () => {
    vi.stubEnv('VERCEL', '');
    const html = renderToStaticMarkup(
      <RootLayout>
        <main id="workspace-main">Contenido</main>
      </RootLayout>,
    );

    expect(html).not.toContain('data-testid="vercel-analytics"');
    expect(html).not.toContain('data-testid="vercel-speed-insights"');
  });
});
