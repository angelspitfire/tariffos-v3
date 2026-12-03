import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { tokenizeScrollWords } from '@/lib/funnel/scroll-reveal-words';
import { ScrollRevealStatement } from './ScrollRevealStatement';

describe('tokenizeScrollWords', () => {
  it('assigns deterministic unique ids from cumulative offsets even when words repeat', () => {
    const tokens = tokenizeScrollWords('de aduana de carga');

    expect(tokens.map((t) => t.word)).toEqual(['de', 'aduana', 'de', 'carga']);
    expect(new Set(tokens.map((t) => t.id)).size).toBe(4);
    expect(tokens[0]?.id).toBe('0:de');
    expect(tokens[2]?.id).toBe('10:de');
    expect(tokens.map((t) => t.hasTrailingSpace)).toEqual([true, true, true, false]);
  });

  it('computes monotonically non-decreasing scroll reveal ranges clamped to 1', () => {
    const tokens = tokenizeScrollWords('uno dos tres cuatro cinco');

    expect(tokens).toHaveLength(5);
    for (const token of tokens) {
      expect(token.range[0]).toBeGreaterThanOrEqual(0);
      expect(token.range[1]).toBeLessThanOrEqual(1);
      expect(token.range[1]).toBeGreaterThan(token.range[0]);
    }
    expect(tokens[0]?.range[0]).toBe(0);
    expect(tokens[4]?.range[1]).toBe(1);
  });

  it('renders full text with whitespace preserved', () => {
    const text = 'Clasificación arancelaria de carga internacional';
    const { container } = render(<ScrollRevealStatement text={text} />);
    expect(container.textContent?.trim()).toBe(text);
  });
});
