// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InlineScript } from '../InlineScript';

describe('InlineScript', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders an executable text/javascript script tag during SSR', () => {
    vi.stubGlobal('window', undefined);
    const html = renderToStaticMarkup(<InlineScript html="window.__boot = true;" />);

    expect(html).toContain('type="text/javascript"');
    expect(html).toContain('window.__boot = true;');
  });

  it('renders as text/plain on the client without triggering React 19 script console error', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { container } = render(<InlineScript html="window.__boot = true;" />);
    const script = container.querySelector('script');

    expect(script).not.toBeNull();
    expect(script?.getAttribute('type')).toBe('text/plain');
    expect(errorSpy).not.toHaveBeenCalledWith(
      expect.stringContaining('Encountered a script tag while rendering React component'),
    );
  });
});
