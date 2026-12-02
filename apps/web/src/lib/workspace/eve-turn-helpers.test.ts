import { describe, expect, it } from 'vitest';
import { extractReasoningText, extractToolActivityItems, formatTurnError } from './eve-turn-helpers';

describe('eve-turn-helpers', () => {
  it('extracts and joins non-empty reasoning parts while ignoring text and tool parts', () => {
    const content = [
      { type: 'reasoning', text: 'Paso 1: Evaluar partida 8504 por función principal.' },
      { type: 'tool-call', toolCallId: 'tc-1', toolName: 'search_tariff', args: { query: 'transformador' } },
      { type: 'reasoning', text: '   ' },
      { type: 'reasoning', text: 'Paso 2: Verificar Nota 2 de la Sección XVI.' },
      { type: 'text', text: 'Clasificación sugerida: 8504.33.00.00.' },
    ];

    expect(extractReasoningText(content)).toBe(
      'Paso 1: Evaluar partida 8504 por función principal.\n\nPaso 2: Verificar Nota 2 de la Sección XVI.',
    );
  });

  it('returns empty string when no reasoning parts exist', () => {
    expect(extractReasoningText([{ type: 'text', text: 'Hola' }])).toBe('');
    expect(extractReasoningText([])).toBe('');
  });

  it('extracts tool activity items and formats turn errors', () => {
    const tools = extractToolActivityItems([
      {
        type: 'tool-call',
        toolCallId: 'tc-1',
        toolName: 'classify_item',
        isPreliminary: true,
        result: { phase: 'Aplicando RGI 1→6…' },
      },
    ]);
    expect(tools).toHaveLength(1);
    expect(tools[0]?.completed).toBe(false);
    expect(tools[0]?.preliminaryPhase).toBe('Aplicando RGI 1→6…');
    expect(formatTurnError('Insufficient credits')).toMatch(/Créditos insuficientes/i);
  });
});
