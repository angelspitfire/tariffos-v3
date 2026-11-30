import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/font/google', () => ({
  Plus_Jakarta_Sans: vi.fn(() => ({ variable: 'font-jakarta-var' })),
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
  it('mounts Vercel Analytics and SpeedInsights inside the root body', () => {
    const html = renderToStaticMarkup(
      <RootLayout>
        <main id="workspace-main">Contenido</main>
      </RootLayout>,
    );

    expect(html).toContain('data-testid="vercel-analytics"');
    expect(html).toContain('data-testid="vercel-speed-insights"');
  });
});
