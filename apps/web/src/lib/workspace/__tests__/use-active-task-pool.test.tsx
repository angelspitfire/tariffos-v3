import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useActiveTaskPool } from '../use-active-task-pool';

describe('useActiveTaskPool ref pruning', () => {
  it('clears slotThreadMapRef entries when inactive slots are pruned', () => {
    const { result } = renderHook(() => useActiveTaskPool());

    let firstSlotKey = '';
    act(() => {
      firstSlotKey = result.current.activateThread('thread-1', 'eve-1', 'Hilo 1');
    });
    expect(result.current.resolveSlotThreadId(firstSlotKey)).toBe('thread-1');

    act(() => {
      result.current.activateThread('thread-2', 'eve-2', 'Hilo 2');
    });

    expect(result.current.slots.some((s) => s.slotKey === firstSlotKey)).toBe(false);
    expect(result.current.resolveSlotThreadId(firstSlotKey)).toBeNull();
  });
});
