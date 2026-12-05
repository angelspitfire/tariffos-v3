import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { AiQualityInspector } from '../organisms/AiQualityInspector';

describe('AiQualityInspector', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays per-classification cost and per-model average cost for model comparison', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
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
              modelUsed: 'gemini-2.5-flash',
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
              estimatedCostUsd: 0.0037,
              createdAt: '2026-12-04T12:00:00Z',
            },
          ],
          modelStats: [
            {
              model: 'gemini-2.5-flash',
              provider: 'google',
              count: 1,
              avgConfidencePct: 94,
              verifiedRatePct: 100,
              totalCostUsd: 0.0037,
              avgCostUsd: 0.0037,
            },
          ],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(<AiQualityInspector />);

    await waitFor(() => {
      expect(screen.getByText('8501.52.10.00')).toBeInTheDocument();
    });
    expect(screen.getByText(/5,000 tok/i)).toBeInTheDocument();
    expect(screen.getAllByText(/\$0\.0037/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Jev: Deep/i)).toBeInTheDocument();
    expect(screen.getByText(/Grounding omitido/i)).toBeInTheDocument();
  });
});
