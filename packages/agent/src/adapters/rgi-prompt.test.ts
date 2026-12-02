import { describe, expect, it } from 'vitest';
import {
  budgetLegalNotes,
  buildRgiSystemPrompt,
  formatCandidatesForRgiPrompt,
} from './rgi-prompt.js';

describe('buildRgiSystemPrompt', () => {
  it('enforces strict RGI 6 8/10-digit literal exclusion before specific subitems and residual fallback', () => {
    const prompt = buildRgiSystemPrompt('VE');
    expect(prompt).toMatch(/8\/10-digit|RGI 6/i);
    expect(prompt).toContain('.19');
    expect(prompt).toContain('.90');
    expect(prompt).toContain('candidates[]');
    expect(prompt).toContain('CC/CA');
    expect(prompt).toContain('560 cm2');
    expect(prompt).toContain('2.90');
    expect(prompt).toContain('1 ml = 1 cm3');
    expect(prompt).toContain('R16');
    expect(prompt).toContain('frigorías/h');
    expect(prompt).toContain('.30');
    expect(prompt).toContain('87.04');
  });

  it('includes WCO RGI 3b food assortment rule keeping uncooked pasta kits in 19.02 rather than 21.06', () => {
    const prompt = buildRgiSystemPrompt('VE');
    expect(prompt).toContain('19.02');
    expect(prompt).toContain('21.06');
    expect(prompt).toContain('RGI 3b');
  });

  it('preserves closed-world, anti-hallucination, Chapter 98 exclusion, and non-VE jurisdiction context', () => {
    const vePrompt = buildRgiSystemPrompt('VE');
    expect(vePrompt).toContain('Decreto 4.944');
    expect(vePrompt).toContain('DO NOT claim "Alto"');
    expect(vePrompt).toContain('98.xx');

    const coPrompt = buildRgiSystemPrompt('CO');
    expect(coPrompt).toContain('destination jurisdiction CO');
    expect(coPrompt).not.toContain('Decreto 4.944');
  });
});

describe('budgetLegalNotes', () => {
  it('prioritizes Section and RGI notes ahead of chapter notes and skips oversized notes without halting', () => {
    const budgeted = budgetLegalNotes(
      [
        { ref: 'Cap. 84 Nota 1', text: 'x'.repeat(30), chapter: '84' },
        { ref: 'Sección XVI Nota Gigante', text: 'g'.repeat(120), chapter: '' },
        { ref: 'Sección XVI Nota 2', text: 'y'.repeat(30), chapter: '' },
        { ref: 'RGI 3b OMA', text: 'z'.repeat(25) },
      ],
      95,
    );

    expect(budgeted.map((n) => n.ref)).toEqual(['Sección XVI Nota 2', 'RGI 3b OMA']);
  });
});

describe('formatCandidatesForRgiPrompt', () => {
  it('sorts budgeted candidates by hsCode ASC and strips retrieval scores and duty noise to prevent anchoring', () => {
    const formatted = formatCandidatesForRgiPrompt(
      [
        {
          hsCode: '8504.22.00.00',
          description: 'Transformadores > 650 kVA',
          adValoremRate: 14,
          ivaRate: 16,
          unit: 'u',
          score: 0.84,
        },
        {
          hsCode: '8504.21.00.00',
          description: 'Transformadores <= 650 kVA',
          adValoremRate: 14,
          ivaRate: 16,
          unit: 'u',
          legalRegime: 'RL-3',
        },
      ],
      10,
    );

    expect(formatted).toEqual([
      { hsCode: '8504.21.00.00', description: 'Transformadores <= 650 kVA', legalRegime: 'RL-3' },
      { hsCode: '8504.22.00.00', description: 'Transformadores > 650 kVA' },
    ]);
    expect('score' in formatted[0]!).toBe(false);
    expect('adValoremRate' in formatted[1]!).toBe(false);
  });
});
