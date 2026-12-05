import { describe, expect, it } from 'vitest';
import { aggregateDecisionStats, mapArtifactToSummary } from './ai-quality-mapper';

describe('ai-quality-mapper decision telemetry', () => {
  it('extracts decisionTelemetry from modelMetadata and aggregates savings stats', () => {
    const baseRow = {
      id: 'a1',
      classificationId: 'cls-1',
      tenantId: 't1',
      filingId: null,
      lineId: 'L1',
      retrievalTrace: { query: 'Laptop', tierUsed: 'tier2_rgi' },
      promptSnapshot: { query: 'Laptop' },
      rerankingScores: { confidencePct: 92, confidenceLevel: 'Alto' },
      sustento: { flags: [] },
      finalDecision: { hsCode: '8471.30.90.90', officialDescription: 'Laptop' },
      createdAt: new Date('2026-12-04T10:00:00Z'),
      tenant: { name: 'Demo' },
    };

    const s1 = mapArtifactToSummary({
      ...baseRow,
      modelMetadata: {
        modelUsed: 'nemotron',
        provider: 'openrouter',
        verifiedAgainstDb: true,
        decisionTelemetry: {
          provider: 'typesafe-jev',
          latencyMs: 95,
          groundingDecision: 'skipped_by_decision',
          rgiComplexityRoute: 'standard_fast',
        },
      },
    });
    const s2 = mapArtifactToSummary({
      ...baseRow,
      id: 'a2',
      modelMetadata: {
        modelUsed: 'nemotron',
        provider: 'openrouter',
        verifiedAgainstDb: true,
        decisionTelemetry: {
          provider: 'typesafe-jev',
          latencyMs: 125,
          groundingDecision: 'triggered_by_decision',
          rgiComplexityRoute: 'deep_escalated',
        },
      },
    });

    const stats = aggregateDecisionStats([s1, s2]);
    expect(stats).toEqual({
      trackedCount: 2,
      avgLatencyMs: 110,
      groundingSkippedCount: 1,
      deepEscalatedCount: 1,
    });
  });
});
