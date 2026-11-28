import { describe, expect, it } from 'vitest';
import { formatSealDate } from './seal-format';

describe('formatSealDate', () => {
  it('formats valid ISO timestamps as dd/mm/yyyy using UTC calendar date', () => {
    expect(formatSealDate('2026-03-05T12:00:00.000Z')).toBe('05/03/2026');
    expect(formatSealDate('2026-11-28T23:59:59.000Z')).toBe('28/11/2026');
  });

  it('falls back cleanly to dd/mm/yyyy format when input is missing or invalid', () => {
    expect(formatSealDate(undefined)).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(formatSealDate('not-a-date')).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  });
});
