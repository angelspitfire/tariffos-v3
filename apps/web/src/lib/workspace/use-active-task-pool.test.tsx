// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveRuntimeReport } from './active-task-pool';
import { useActiveTaskPool } from './use-active-task-pool';

const RUNNING_REPORT: LiveRuntimeReport = {
  isRunning: true,
  phaseLabel: 'Aplicando RGI 1→6…',
  pendingArtifacts: [],
  hasFinishedCanvas: false,
};

const SETTLED_REPORT: LiveRuntimeReport = {
  isRunning: false,
  phaseLabel: '',
  pendingArtifacts: [],
  hasFinishedCanvas: true,
  latestHsCode: '8504.40.90.00',
};

describe('useActiveTaskPool', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps running thread alive when switching away, reuses slot on return, and alerts + auto-prunes on completion', () => {
    const onCompleted = vi.fn();
    const { result } = renderHook(() => useActiveTaskPool({ onBackgroundTaskCompleted: onCompleted }));

    const firstKey = result.current.activeSlotKey;
    act(() => {
      result.current.bindSlotThread(firstKey, 't-1', 'eve-1', 'Inversor solar');
      result.current.reportSlotStatus(firstKey, RUNNING_REPORT);
    });

    // Switch to new task while t-1 is still running
    act(() => {
      result.current.activateNewThread();
    });
    const secondKey = result.current.activeSlotKey;
    expect(secondKey).not.toBe(firstKey);
    expect(result.current.slots).toHaveLength(2);

    // Return to t-1 -> reuses firstKey without remounting
    act(() => {
      result.current.activateThread('t-1', 'eve-1', 'Inversor solar');
    });
    expect(result.current.activeSlotKey).toBe(firstKey);
    // secondKey was idle, so switching away prunes it immediately
    expect(result.current.slots.map((s) => s.slotKey)).toEqual([firstKey]);

    // Move away again while firstKey still running, then finish firstKey in background
    act(() => {
      result.current.activateThread('t-2', 'eve-2', 'Tasa BCV');
    });
    expect(result.current.slots).toHaveLength(2);

    act(() => {
      result.current.reportSlotStatus(firstKey, SETTLED_REPORT);
    });
    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(onCompleted.mock.calls[0]?.[0]).toMatchObject({ slotKey: firstKey, threadId: 't-1' });
    expect(onCompleted.mock.calls[0]?.[1]).toMatchObject({ hasFinishedCanvas: true, latestHsCode: '8504.40.90.00' });

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current.slots.map((s) => s.slotKey)).not.toContain(firstKey);
  });

  it('enforces max 4 background running slots', () => {
    const { result } = renderHook(() => useActiveTaskPool());
    for (let i = 1; i <= 6; i += 1) {
      const k = result.current.activeSlotKey;
      act(() => {
        result.current.bindSlotThread(k, `t-${i}`, `eve-${i}`);
        result.current.reportSlotStatus(k, { ...RUNNING_REPORT, phaseLabel: `Paso ${i}` });
        result.current.activateNewThread();
      });
    }
    const background = result.current.slots.filter((s) => s.slotKey !== result.current.activeSlotKey);
    expect(background).toHaveLength(4);
    expect(background.map((s) => s.threadId)).toEqual(['t-3', 't-4', 't-5', 't-6']);
  });
});
