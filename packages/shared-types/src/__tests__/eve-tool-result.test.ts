import { describe, expect, it } from 'vitest';
import { EveToolResultSchema, parseEveToolResult } from '../index.js';

const sampleEnvelope = {
  assistantMessage: 'Clasificado en 8504.40.90.00',
  classificationStatus: 'classified' as const,
  inlineComponents: [],
  canvasComponents: [],
};

const sampleCalculator = {
  type: 'calculator' as const,
  id: 'calc-1',
  title: 'Liquidación CIF',
  hsCode: '8504.40.90.00',
  adValoremPercent: 12,
  vatPercent: 16,
  customsServiceFeePercent: 1,
  currencyCode: 'USD',
  localCurrencyCode: 'VES',
  suggestedExchangeRate: 50,
  exemptionAvailable: false,
};

describe('EveToolResultSchema & parseEveToolResult', () => {
  it('validates discriminated union variants with explicit kind', () => {
    const env = EveToolResultSchema.parse({ kind: 'envelope', envelope: sampleEnvelope });
    expect(env.kind).toBe('envelope');

    const calc = EveToolResultSchema.parse({
      kind: 'calculator_patch',
      calculatorComponent: sampleCalculator,
    });
    expect(calc.kind).toBe('calculator_patch');

    const review = EveToolResultSchema.parse({
      kind: 'dossier_review_patch',
      reviewStatus: 'in_review',
      reason: 'Requiere validación técnica',
      invokedBySkill: 'request_dossier_review',
      missingFields: ['potencia'],
    });
    expect(review.kind).toBe('dossier_review_patch');

    const queued = EveToolResultSchema.parse({
      kind: 'batch_queued',
      filingId: 'fil-batch-99',
      fileName: 'manifiesto.xlsx',
      totalItems: 84,
      executionMode: 'inngest',
      threadId: 'thr-1',
    });
    expect(queued.kind).toBe('batch_queued');
  });

  it('normalizes legacy un-tagged tool outputs via parseEveToolResult', () => {
    expect(parseEveToolResult({ line: {}, envelope: sampleEnvelope })?.kind).toBe('envelope');
    expect(
      parseEveToolResult({ exchangeRate: 50, calculatorComponent: sampleCalculator })?.kind,
    ).toBe('calculator_patch');
    expect(
      parseEveToolResult({
        reviewStatus: 'in_review',
        reason: 'Falta ficha técnica',
        hsCode: '8504.40.90.00',
      })?.kind,
    ).toBe('dossier_review_patch');
  });

  it('returns null for unrecognized or malformed payloads', () => {
    expect(parseEveToolResult(null)).toBeNull();
    expect(parseEveToolResult({ foo: 'bar' })).toBeNull();
    expect(parseEveToolResult({ kind: 'envelope', envelope: { bad: true } })).toBeNull();
  });
});
