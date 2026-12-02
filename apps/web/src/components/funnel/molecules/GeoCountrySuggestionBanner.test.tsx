import { act, render } from '@testing-library/react';
import { createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { GeoCountrySuggestionBanner } from './GeoCountrySuggestionBanner';

describe('GeoCountrySuggestionBanner hydration', () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it('hydrates without mismatch even when sessionStorage already marks the banner dismissed', () => {
    const serverHtml = renderToString(
      createElement(GeoCountrySuggestionBanner, { detectedCountryCode: 'VE' }),
    );
    expect(serverHtml).toContain('Edición local sugerida');

    window.sessionStorage.setItem('tariffos_geo_banner_dismissed_v1', '1');

    const container = document.createElement('div');
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    const recoverableErrors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      act(() => {
        root = hydrateRoot(
          container,
          createElement(GeoCountrySuggestionBanner, { detectedCountryCode: 'VE' }),
          {
            onRecoverableError: (err) => recoverableErrors.push(err),
          },
        );
      });

      expect(recoverableErrors).toEqual([]);
      expect(container.textContent).toBe('');
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
    }
  });

  it('renders cleanly on client when not dismissed', () => {
    const { getByRole } = render(<GeoCountrySuggestionBanner detectedCountryCode="VE" />);
    expect(getByRole('link', { name: /Ver edición Venezuela/i })).toHaveAttribute('href', '/ve');
  });
});
