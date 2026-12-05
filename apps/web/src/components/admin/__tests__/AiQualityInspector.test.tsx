import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AiQualityInspector } from '../organisms/AiQualityInspector';

describe('AiQualityInspector', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays per-classification cost, Jev routing badges, model stats, and drawer telemetry', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            artifacts: [
              {
                id: 'art-1',
                classificationId: 'cls-1',
                tenantId: 'ten-1',
                tenantName: 'Aduanas Alpha',
                query: 'Motor eléctrico trifásico 5 HP',
                hsCode: '8501.52.10.00',
                officialDescription: 'Motores de corriente alterna',
                modelUsed: 'gemini-4-hydrogen',
                provider: 'google',
                tierUsed: 'tier2_rgi_llm',
                confidencePct: 94,
                confidenceLevel: 'Alto',
                verifiedAgainstDb: true,
                flagCount: 0,
                decisionProvider: 'typesafe-jev',
                decisionLatencyMs: 92,
                groundingDecision: 'skipped_by_decision',
                rgiComplexityRoute: 'deep_escalated',
                inputTokens: 4000,
                outputTokens: 1000,
                estimatedCostUsd: 0.0135,
                createdAt: '2026-12-04T12:00:00Z',
              },
              {
                id: 'art-2',
                classificationId: 'cls-2',
                tenantId: 'ten-1',
                tenantName: 'Aduanas Alpha',
                query: 'Cable UTP Cat6 305m',
                hsCode: '8544.49.10.00',
                officialDescription: 'Conductores eléctricos',
                modelUsed: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
                provider: 'nvidia',
                tierUsed: 'tier2_rgi_llm',
                confidencePct: 97,
                confidenceLevel: 'Alto',
                verifiedAgainstDb: true,
                flagCount: 0,
                decisionProvider: 'typesafe-jev',
                decisionLatencyMs: 68,
                groundingDecision: 'triggered_by_decision',
                rgiComplexityRoute: 'standard_fast',
                inputTokens: 3000,
                outputTokens: 800,
                estimatedCostUsd: 0.0008,
                createdAt: '2026-12-04T12:05:00Z',
              },
            ],
            modelStats: [
              {
                model: 'gemini-4-hydrogen',
                provider: 'google',
                count: 1,
                avgConfidencePct: 94,
                verifiedRatePct: 100,
                totalCostUsd: 0.0135,
                avgCostUsd: 0.0135,
              },
              {
                model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
                provider: 'nvidia',
                count: 1,
                avgConfidencePct: 97,
                verifiedRatePct: 100,
                totalCostUsd: 0.0008,
                avgCostUsd: 0.0008,
              },
            ],
            decisionStats: {
              trackedCount: 2,
              avgLatencyMs: 80,
              groundingSkippedCount: 1,
              deepEscalatedCount: 1,
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            artifact: {
              id: 'art-1',
              classificationId: 'cls-1',
              tenantId: 'ten-1',
              tenantName: 'Aduanas Alpha',
              filingId: null,
              lineId: 'l-1',
              query: 'Motor eléctrico trifásico 5 HP',
              hsCode: '8501.52.10.00',
              officialDescription: 'Motores de corriente alterna',
              modelUsed: 'gemini-4-hydrogen',
              provider: 'google',
              tierUsed: 'tier2_rgi_llm',
              confidencePct: 94,
              confidenceLevel: 'Alto',
              verifiedAgainstDb: true,
              flagCount: 0,
              decisionProvider: 'typesafe-jev',
              decisionLatencyMs: 92,
              groundingDecision: 'skipped_by_decision',
              rgiComplexityRoute: 'deep_escalated',
              inputTokens: 4000,
              outputTokens: 1000,
              estimatedCostUsd: 0.0135,
              createdAt: '2026-12-04T12:00:00Z',
              retrievalTrace: {},
              promptSnapshot: {},
              modelMetadata: { provider: 'google' },
              rerankingScores: {},
              sustento: { rgiSteps: [], flags: [] },
              finalDecision: { hsCode: '8501.52.10.00' },
            },
          }),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    render(<AiQualityInspector />);

    await waitFor(() => {
      expect(screen.getByText('8501.52.10.00')).toBeInTheDocument();
    });

    // Aggregate Jev savings card
    expect(screen.getByText(/2 rutas/i)).toBeInTheDocument();
    expect(screen.getByText(/Latencia media: 80 ms/i)).toBeInTheDocument();

    // Per-row tokens, costs, and Jev badges
    expect(screen.getByText(/5,000 tok/i)).toBeInTheDocument();
    expect(screen.getByText(/3,800 tok/i)).toBeInTheDocument();
    expect(screen.getAllByText(/\$0\.0135/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/\$0\.0008/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Jev: Deep/i)).toBeInTheDocument();
    expect(screen.getByText(/Jev: Fast/i)).toBeInTheDocument();
    expect(screen.getByText(/Grounding omitido/i)).toBeInTheDocument();

    // Open DecisionArtifactDrawer and verify detailed cost + Jev telemetry
    fireEvent.click(screen.getByText('Motor eléctrico trifásico 5 HP'));
    await waitFor(() => {
      expect(screen.getByText(/4,000 in \/ 1,000 out/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/\$0\.01350/)).toBeInTheDocument();
    expect(screen.getByText(/deep_escalated · 92ms · skipped_by_decision/i)).toBeInTheDocument();
  });
});
