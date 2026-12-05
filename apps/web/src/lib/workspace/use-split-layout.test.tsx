// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import type { KeyboardEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useWorkspaceShellLayout } from './use-split-layout';

describe('useWorkspaceShellLayout default split width', () => {
  it('gives Canvas 60% by default (chatWidthPct = 40) for standard Canvas', () => {
    const { result } = renderHook(() =>
      useWorkspaceShellLayout({
        activeThreadId: 't-1',
        hasCanvas: true,
        isBatchCanvas: false,
        themePreference: 'light',
        onSaveTheme: vi.fn(),
      }),
    );

    expect(result.current.chatWidthPct).toBe(40);
  });

  it('gives Canvas 70% by default (chatWidthPct = 30) when batch Canvas is active', () => {
    const { result } = renderHook(() =>
      useWorkspaceShellLayout({
        activeThreadId: 't-batch',
        hasCanvas: true,
        isBatchCanvas: true,
        themePreference: 'light',
        onSaveTheme: vi.fn(),
      }),
    );

    expect(result.current.chatWidthPct).toBe(30);
  });

  it('preserves manual keyboard resize in context and resets to context default when switching threads', () => {
    const { result, rerender } = renderHook(
      ({ threadId, isBatch }: { threadId: string; isBatch: boolean }) =>
        useWorkspaceShellLayout({
          activeThreadId: threadId,
          hasCanvas: true,
          isBatchCanvas: isBatch,
          themePreference: 'light',
          onSaveTheme: vi.fn(),
        }),
      { initialProps: { threadId: 't-1', isBatch: true } },
    );

    expect(result.current.chatWidthPct).toBe(30);

    act(() => {
      result.current.handleResizeKeyDown({
        key: 'ArrowRight',
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent<HTMLElement>);
    });
    expect(result.current.chatWidthPct).toBe(34);

    rerender({ threadId: 't-2', isBatch: false });
    expect(result.current.chatWidthPct).toBe(40);
  });
});
