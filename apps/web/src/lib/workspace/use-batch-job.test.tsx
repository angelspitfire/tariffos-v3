// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { A2UIEnvelope } from '@tariffos/shared-types';
import { JURISDICTIONS } from './jurisdictions';

const mocks = vi.hoisted(() => ({
  useRealtime: vi.fn(),
  submitBatchFile: vi.fn(),
  fetchBatchResult: vi.fn(),
  fetchBatchRealtimeToken: vi.fn(),
  isCloudModeEnabled: vi.fn(),
}));

vi.mock('inngest/react', () => ({
  useRealtime: mocks.useRealtime,
}));

vi.mock('./batch-client', () => ({
  submitBatchFile: mocks.submitBatchFile,
  fetchBatchResult: mocks.fetchBatchResult,
  fetchBatchRealtimeToken: mocks.fetchBatchRealtimeToken,
}));

vi.mock('@/lib/runtime-config', () => ({
  isCloudModeEnabled: mocks.isCloudModeEnabled,
}));

import { useBatchJob } from './use-batch-job';

const VE_JURISDICTION = JURISDICTIONS[0]!;

const SAMPLE_ENVELOPE: A2UIEnvelope = {
  assistantMessage: 'Lote listo',
  classificationStatus: 'classified',
  inlineComponents: [],
  canvasComponents: [
    {
      type: 'dossier',
      id: 'dos-1',
      title: 'Dictamen',
      hsCode: '8504.40.90.00',
      officialDescription: 'Convertidores estáticos',
      jurisdictionName: 'Venezuela (SENIAT)',
      confidenceLevel: 'Alto',
      confidencePct: 92,
      confidenceReason: 'Match',
      rgiSteps: [],
      legalNotes: [],
      technicalSpecs: [],
      permits: [],
      rejectedAlternatives: [],
      reviewStatus: 'draft_ai',
    },
  ],
};

describe('useBatchJob', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mocks.isCloudModeEnabled.mockReturnValue(true);
    mocks.useRealtime.mockReturnValue({
      connectionStatus: 'error',
      runStatus: 'running',
      messages: { byTopic: {} },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not reset the 4s polling interval when parent passes a fresh params object', async () => {
    mocks.submitBatchFile.mockResolvedValueOnce({
      filingId: 'fil-poll-1',
      queued: true,
      totalItems: 3,
      fileName: 'lote.xlsx',
      envelope: null,
    });
    mocks.fetchBatchResult.mockResolvedValue({
      filingId: 'fil-poll-1',
      status: 'In progress',
      totalLines: 0,
      envelope: null,
    });

    const onBatchCompleted = vi.fn();
    const pushToast = vi.fn();

    const { result, rerender } = renderHook(
      ({ tick }) =>
        useBatchJob({
          jurisdiction: VE_JURISDICTION,
          deepMode: false,
          approvalWorkflowMode: 'agent_decides',
          onBatchCompleted,
          pushToast: (msg, v) => pushToast(tick, msg, v),
        }),
      { initialProps: { tick: 1 } },
    );

    await act(async () => {
      await result.current.startBatchUpload(new File(['a'], 'lote.xlsx'));
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    rerender({ tick: 2 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_200);
    });

    expect(mocks.fetchBatchResult).toHaveBeenCalledTimes(1);
  });

  it('stops polling and notifies user when polled batch status becomes Failed', async () => {
    mocks.submitBatchFile.mockResolvedValueOnce({
      filingId: 'fil-fail-1',
      queued: true,
      totalItems: 2,
      fileName: 'rota.pdf',
      envelope: null,
    });
    mocks.fetchBatchResult.mockResolvedValueOnce({
      filingId: 'fil-fail-1',
      status: 'Failed',
      totalLines: 0,
      envelope: null,
    });

    const pushToast = vi.fn();
    const { result } = renderHook(() =>
      useBatchJob({
        jurisdiction: VE_JURISDICTION,
        deepMode: false,
        onBatchCompleted: vi.fn(),
        pushToast,
      }),
    );

    await act(async () => {
      await result.current.startBatchUpload(new File(['a'], 'rota.pdf'));
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_100);
    });

    expect(result.current.activeJob).toBeNull();
    expect(pushToast).toHaveBeenCalledWith(expect.stringMatching(/rota\.pdf/i), 'warning');
  });

  it('applies approvalWorkflowMode to completed batch envelopes', async () => {
    mocks.isCloudModeEnabled.mockReturnValue(false);
    mocks.submitBatchFile.mockResolvedValueOnce({
      filingId: 'fil-policy-1',
      queued: false,
      totalItems: 1,
      fileName: 'lote.csv',
      envelope: SAMPLE_ENVELOPE,
    });

    const onBatchCompleted = vi.fn();
    const { result } = renderHook(() =>
      useBatchJob({
        jurisdiction: VE_JURISDICTION,
        deepMode: false,
        approvalWorkflowMode: 'always_review',
        onBatchCompleted,
        pushToast: vi.fn(),
      }),
    );

    await act(async () => {
      await result.current.startBatchUpload(new File(['a'], 'lote.csv'));
    });

    const emittedMsg = onBatchCompleted.mock.calls[0]?.[0] as { envelope: A2UIEnvelope };
    const dossier = emittedMsg.envelope.canvasComponents[0];
    expect(dossier).toMatchObject({ type: 'dossier', reviewStatus: 'in_review' });
  });

  it('memoizes bannerState reference across unrelated re-renders while job state is unchanged', async () => {
    mocks.isCloudModeEnabled.mockReturnValue(true);
    mocks.submitBatchFile.mockResolvedValueOnce({
      filingId: 'fil-memo-1',
      queued: true,
      totalItems: 3,
      fileName: 'memo.pdf',
      envelope: null,
    });

    const { result, rerender } = renderHook(
      ({ deepMode }: { deepMode: boolean }) =>
        useBatchJob({
          jurisdiction: VE_JURISDICTION,
          deepMode,
          onBatchCompleted: vi.fn(),
          pushToast: vi.fn(),
        }),
      { initialProps: { deepMode: false } },
    );

    await act(async () => {
      await result.current.startBatchUpload(new File(['a'], 'memo.pdf'));
    });

    const firstBanner = result.current.bannerState;
    expect(firstBanner).not.toBeNull();
    rerender({ deepMode: true });
    expect(result.current.bannerState).toBe(firstBanner);
  });

  it('attaches to an existing queued filingId (e.g. from Eve or F5 reload), settles with feedback message, and passes targetThreadId', async () => {
    const manifestEnvelope: A2UIEnvelope = {
      assistantMessage: 'Lote procesado: 2 ítems (1 clasificados, 1 requieren triage).',
      classificationStatus: 'needs_details',
      workflowState: 'proposed_review',
      inlineComponents: [],
      canvasComponents: [
        {
          type: 'batch_manifest',
          id: 'fil-eve-99',
          title: 'Lote: factura-99.xlsx',
          currencyCode: 'USD',
          items: [
            {
              lineNumber: 1,
              skuOrRef: 'A-1',
              description: 'Café molido 500g',
              sourceDoc: 'factura-99.xlsx',
              quantityText: '10 u',
              hsCode: '0901.21.00.20',
              adValoremPercent: 40,
              vatPercent: 16,
              legalRegime: 'RL-5',
              currencyCode: 'USD',
              fobValue: 500,
              status: 'classified',
              confidenceLevel: 'Alto',
              confidencePct: 95,
              confidenceReason: 'Exacto',
              clarifyingQuestions: [],
              rejectedAlternatives: [],
            },
            {
              lineNumber: 2,
              skuOrRef: 'B-2',
              description: 'Transformador eléctrico',
              sourceDoc: 'factura-99.xlsx',
              quantityText: '2 u',
              hsCode: '8504.21.00.00',
              adValoremPercent: 14,
              vatPercent: 16,
              legalRegime: 'RL-20',
              currencyCode: 'USD',
              fobValue: 2500,
              status: 'needs_review',
              confidenceLevel: 'Medio',
              confidencePct: 68,
              confidenceReason: 'Falta potencia nominal kVA',
              clarifyingQuestions: [
                {
                  id: 'q-kva',
                  question: '¿Cuál es la potencia en kVA?',
                  fieldKey: 'power_kva',
                  inputType: 'text',
                },
              ],
              rejectedAlternatives: [],
            },
          ],
        },
      ],
    };

    mocks.fetchBatchResult.mockResolvedValueOnce({
      filingId: 'fil-eve-99',
      status: 'Completed',
      totalLines: 2,
      envelope: manifestEnvelope,
    });

    const onBatchCompleted = vi.fn();
    const { result } = renderHook(() =>
      useBatchJob({
        jurisdiction: VE_JURISDICTION,
        deepMode: false,
        onBatchCompleted,
        pushToast: vi.fn(),
      }),
    );

    await act(async () => {
      result.current.attachBatchJob({
        filingId: 'fil-eve-99',
        fileName: 'factura-99.xlsx',
        totalItems: 2,
        threadId: 'thr-99',
      });
      await Promise.resolve();
    });

    expect(onBatchCompleted).toHaveBeenCalledTimes(1);
    const [msg, targetThreadId] = onBatchCompleted.mock.calls[0] as [
      { text: string; id: string },
      string | null | undefined,
    ];
    expect(targetThreadId).toBe('thr-99');
    expect(msg.id).toBe('msg-batch-fil-eve-99');
    expect(msg.text).toContain('1');
    expect(msg.text).toContain('Transformador eléctrico');
    expect(msg.text).toContain('kVA');
  });

  it('prevents re-attaching a dismissed filingId and keeps activeJob alive on transient fetch errors', async () => {
    mocks.fetchBatchResult
      .mockRejectedValueOnce(new Error('502 Bad Gateway'))
      .mockResolvedValue({ filingId: 'fil-transient-1', status: 'In progress', totalLines: 0, envelope: null });

    const pushToast = vi.fn();
    const { result } = renderHook(() =>
      useBatchJob({
        jurisdiction: VE_JURISDICTION,
        deepMode: false,
        onBatchCompleted: vi.fn(),
        pushToast,
      }),
    );

    await act(async () => {
      result.current.attachBatchJob({
        filingId: 'fil-transient-1',
        fileName: 'transient.xlsx',
        totalItems: 10,
        threadId: 'thr-t1',
      });
      await Promise.resolve();
    });

    expect(result.current.activeJob?.filingId).toBe('fil-transient-1');
    expect(pushToast).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.dismissJob();
    });
    expect(result.current.activeJob).toBeNull();

    await act(async () => {
      result.current.attachBatchJob({
        filingId: 'fil-transient-1',
        fileName: 'transient.xlsx',
        totalItems: 10,
        threadId: 'thr-t1',
      });
      await Promise.resolve();
    });
    expect(result.current.activeJob).toBeNull();
  });

  it('tracks multiple concurrent batch jobs keyed by filingId without clobbering earlier jobs', async () => {
    mocks.isCloudModeEnabled.mockReturnValue(true);
    mocks.fetchBatchResult.mockImplementation(async (filingId: string) => ({
      filingId,
      status: 'In progress',
      totalLines: 0,
      envelope: null,
    }));

    const { result, rerender } = renderHook(
      ({ activeThreadId }: { activeThreadId: string | null }) =>
        useBatchJob({
          jurisdiction: VE_JURISDICTION,
          deepMode: false,
          activeThreadId,
          onBatchCompleted: vi.fn(),
          pushToast: vi.fn(),
        }),
      { initialProps: { activeThreadId: 'thr-1' } },
    );

    await act(async () => {
      result.current.attachBatchJob({
        filingId: 'fil-a',
        fileName: 'lote-a.xlsx',
        totalItems: 5,
        threadId: 'thr-1',
      });
      result.current.attachBatchJob({
        filingId: 'fil-b',
        fileName: 'lote-b.xlsx',
        totalItems: 8,
        threadId: 'thr-2',
      });
      await Promise.resolve();
    });

    expect(Object.keys(result.current.activeJobsByFilingId)).toEqual(['fil-a', 'fil-b']);
    expect(result.current.activeJob?.filingId).toBe('fil-a');
    expect(result.current.bannerStates).toHaveLength(2);

    rerender({ activeThreadId: 'thr-2' });
    expect(result.current.activeJob?.filingId).toBe('fil-b');

    act(() => {
      result.current.dismissJob('fil-a');
    });
    expect(Object.keys(result.current.activeJobsByFilingId)).toEqual(['fil-b']);
    expect(result.current.activeJob?.filingId).toBe('fil-b');
  });
});
