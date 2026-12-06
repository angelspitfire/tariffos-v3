import { describe, expect, it } from 'vitest';
import { alt, contentType, dynamic, size } from '../opengraph-image';

describe('opengraph-image static configuration', () => {
  it('forces static generation so Next.js does not bundle sharp into a serverless function', () => {
    expect(dynamic).toBe('force-static');
  });

  it('uses Haforis branding instead of TariffOS in alt text', () => {
    expect(alt).toContain('Haforis');
    expect(alt).not.toMatch(/tariffos/i);
    expect(size).toEqual({ width: 1200, height: 630 });
    expect(contentType).toBe('image/png');
  });
});
