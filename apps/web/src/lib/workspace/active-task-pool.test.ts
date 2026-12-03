import { describe, expect, it } from 'vitest';
import type { BatchBannerState } from './use-batch-job';
import type { WorkspaceThread } from './types';
import {
  MAX_BACKGROUND_TASK_SLOTS,
  areLiveRuntimeReportsEqual,
  buildUnifiedLiveTasks,
  createEveSyntheticThreadId,
  extractLiveRuntimeReportFromEve,
  pruneInactiveTaskSlots,
  resolveSlotTargetThreadId,
  type TaskSlot,
} from './active-task-pool';

function makeSlot(overrides: Partial<TaskSlot>): TaskSlot {
  return {
    slotKey: 'slot-1',
    threadId: 't-1',
    eveSessionId: 'eve-1',
    title: 'Inversor solar',
    isRunning: false,
    phaseLabel: '',
    pendingArtifacts: [],
    startedAt: 100,
    ...overrides,
  };
}

describe('active-task-pool', () => {
  it('extracts idle report with hasFinishedCanvas when stream settles', () => {
    const idleReport = extractLiveRuntimeReportFromEve(
      [
        {
          id: 'a-1',
          role: 'assistant',
          content: [
            {
              type: 'tool-call',
              toolCallId: 'tc-1',
              toolName: 'classify_item',
              args: { description: 'Inversor' },
              result: {
                envelope: {
                  inlineComponents: [],
                  canvasComponents: [{ type: 'dossier', hsCode: '8504.40.90.00' }],
                },
              },
            },
          ],
        },
      ],
      false,
    );

    expect(idleReport).toEqual({
      isRunning: false,
      phaseLabel: '',
      pendingArtifacts: [],
      hasFinishedCanvas: true,
      latestHsCode: '8504.40.90.00',
    });
  });

  it('extracts running phase and pending Canvas artifacts while streaming', () => {
    const running = extractLiveRuntimeReportFromEve(
      [
        {
          id: 'a-1',
          role: 'assistant',
          content: [
            {
              type: 'tool-call',
              toolCallId: 'tc-cls',
              toolName: 'classify_item',
              args: { description: 'Inversor solar' },
              isPreliminary: true,
              result: { phase: 'Aplicando RGI 1→6…' },
            },
          ],
        },
      ],
      true,
    );

    expect(running.isRunning).toBe(true);
    expect(running.phaseLabel).toBe('Aplicando RGI 1→6…');
    expect(running.pendingArtifacts).toHaveLength(1);
    expect(areLiveRuntimeReportsEqual(running, { ...running })).toBe(true);
  });

  it('prunes idle inactive slots and caps background running slots at MAX_BACKGROUND_TASK_SLOTS', () => {
    const slots: TaskSlot[] = [
      makeSlot({ slotKey: 'idle-old', isRunning: false, startedAt: 10 }),
      makeSlot({ slotKey: 'bg-1', isRunning: true, startedAt: 20 }),
      makeSlot({ slotKey: 'bg-2', isRunning: true, startedAt: 30 }),
      makeSlot({ slotKey: 'bg-3', isRunning: true, startedAt: 40 }),
      makeSlot({ slotKey: 'bg-4', isRunning: true, startedAt: 50 }),
      makeSlot({ slotKey: 'bg-5', isRunning: true, startedAt: 60 }),
      makeSlot({ slotKey: 'active', isRunning: false, startedAt: 70 }),
    ];

    const kept = pruneInactiveTaskSlots(slots, 'active');
    expect(kept.map((s) => s.slotKey)).toEqual(['bg-2', 'bg-3', 'bg-4', 'bg-5', 'active']);
    expect(kept.filter((s) => s.slotKey !== 'active')).toHaveLength(MAX_BACKGROUND_TASK_SLOTS);
  });

  it('builds unified live tasks across Eve slots and active Inngest batch upload', () => {
    const threads: WorkspaceThread[] = [
      {
        id: 't-1',
        title: 'Inversor solar 5 kW',
        jurisdictionId: 've-seniat',
        status: 'regular',
        messages: [],
        createdAt: '2026-11-28T10:00:00Z',
        updatedAt: '2026-11-28T10:00:00Z',
      },
    ];
    const slots: TaskSlot[] = [
      makeSlot({
        slotKey: 'slot-1',
        threadId: 't-1',
        isRunning: true,
        phaseLabel: 'Aplicando RGI 1→6…',
      }),
    ];
    const banner: BatchBannerState = {
      fileName: 'factura-12.xlsx',
      totalItems: 12,
      connectionStatus: 'polling',
      progress: {
        filingId: 'f-1',
        stage: 'classifying',
        label: 'Clasificando 6/12 ítems…',
        completedItems: 6,
        totalItems: 12,
        progressPct: 50,
        ts: 1,
      },
    };

    const tasks = buildUnifiedLiveTasks(slots, threads, banner, 't-1');
    expect(tasks).toEqual([
      {
        id: 'eve:slot-1',
        kind: 'eve',
        slotKey: 'slot-1',
        threadId: 't-1',
        title: 'Inversor solar 5 kW',
        phaseLabel: 'Aplicando RGI 1→6…',
      },
      {
        id: 'batch:upload',
        kind: 'batch',
        threadId: 't-1',
        title: 'factura-12.xlsx',
        phaseLabel: 'Clasificando 6/12 ítems…',
        progressPct: 50,
      },
    ]);
  });

  it('extracts queuedBatchJob when Eve completes an enqueue_invoice_batch tool call', () => {
    const report = extractLiveRuntimeReportFromEve(
      [
        {
          id: 'msg-a-batch',
          role: 'assistant',
          content: [
            {
              type: 'tool-call',
              toolCallId: 'tc-batch-1',
              toolName: 'enqueue_invoice_batch',
              result: {
                kind: 'batch_queued',
                filingId: 'fil-queue-88',
                fileName: 'manifiesto-88.xlsx',
                totalItems: 88,
                executionMode: 'inngest',
              },
            },
          ],
        },
      ],
      false,
    );

    expect(report.queuedBatchJob).toEqual({
      filingId: 'fil-queue-88',
      fileName: 'manifiesto-88.xlsx',
      totalItems: 88,
    });
  });

  it('mints canonical synthetic Eve thread IDs and resolves coordinator slot targets consistently', () => {
    expect(createEveSyntheticThreadId('slot-3')).toBe('thread-eve-slot-3');
    expect(
      resolveSlotTargetThreadId({
        slotThreadId: null,
        activeThreadId: 'thr-active',
        slotKey: 'slot-1',
        activeSlotKey: 'slot-1',
        fallbackToActiveThread: true,
      }),
    ).toBe('thr-active');
    expect(
      resolveSlotTargetThreadId({
        slotThreadId: null,
        activeThreadId: 'thr-active',
        slotKey: 'slot-2',
        activeSlotKey: 'slot-1',
        fallbackToActiveThread: true,
      }),
    ).toBe('thread-eve-slot-2');
    expect(
      resolveSlotTargetThreadId({
        slotThreadId: null,
        activeThreadId: null,
        slotKey: 'slot-1',
        activeSlotKey: 'slot-1',
      }),
    ).toBeUndefined();
  });
});
