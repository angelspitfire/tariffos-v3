// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import type { KeyboardEvent } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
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

  it('measures pointer resize against data-workspace-split-row rather than nested Canvas column', () => {
    const { result } = renderHook(() =>
      useWorkspaceShellLayout({
        activeThreadId: 't-resize',
        hasCanvas: true,
        isBatchCanvas: false,
        themePreference: 'light',
        onSaveTheme: vi.fn(),
      }),
    );

    const splitRow = document.createElement('div');
    splitRow.setAttribute('data-workspace-split-row', 'true');
    splitRow.getBoundingClientRect = () =>
      ({ left: 0, width: 1000, top: 0, right: 1000, bottom: 800, height: 800, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    const canvasCol = document.createElement('div');
    canvasCol.getBoundingClientRect = () =>
      ({ left: 400, width: 600, top: 0, right: 1000, bottom: 800, height: 800, x: 400, y: 0, toJSON: () => ({}) }) as DOMRect;

    const separator = document.createElement('div');
    canvasCol.appendChild(separator);
    splitRow.appendChild(canvasCol);
    document.body.appendChild(splitRow);

    try {
      act(() => {
        result.current.handleStartResize({
          currentTarget: separator,
          preventDefault: vi.fn(),
        } as unknown as React.PointerEvent<HTMLElement>);
      });
      expect(document.body.style.userSelect).toBe('none');

      act(() => {
        window.dispatchEvent(new MouseEvent('pointermove', { clientX: 500 }) as PointerEvent);
      });
      expect(result.current.chatWidthPct).toBe(50);

      act(() => {
        window.dispatchEvent(new MouseEvent('pointermove', { clientX: 320 }) as PointerEvent);
      });
      expect(result.current.chatWidthPct).toBe(32);

      act(() => {
        window.dispatchEvent(new MouseEvent('pointerup') as PointerEvent);
      });
      expect(document.body.style.userSelect).toBe('');
    } finally {
      splitRow.remove();
    }
  });
});

describe('useWorkspaceShellLayout theme resolution', () => {
  it('resolves system themePreference from prefers-color-scheme and reacts to OS changes', () => {
    let matches = true;
    const listeners = new Set<() => void>();
    const matchMediaMock = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? matches : false,
      media: query,
      addEventListener: (_event: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_event: string, cb: () => void) => listeners.delete(cb),
    }));
    vi.stubGlobal('matchMedia', matchMediaMock);

    try {
      const onSaveTheme = vi.fn();
      const { result } = renderHook(() =>
        useWorkspaceShellLayout({
          activeThreadId: 't-1',
          hasCanvas: false,
          themePreference: 'system',
          onSaveTheme,
        }),
      );

      expect(result.current.isDark).toBe(true);
      expect(document.documentElement.classList.contains('dark')).toBe(true);

      act(() => {
        matches = false;
        listeners.forEach((cb) => cb());
      });

      expect(result.current.isDark).toBe(false);
      expect(document.documentElement.classList.contains('dark')).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('preserves stored dark theme while profileHydrated is false instead of clobbering localStorage with light', () => {
    window.localStorage.setItem('tariffos-theme-preference', 'dark');
    document.documentElement.classList.add('dark');

    const { result, rerender } = renderHook(
      ({ hydrated, pref }: { hydrated: boolean; pref: 'light' | 'dark' | 'system' }) =>
        useWorkspaceShellLayout({
          activeThreadId: 't-1',
          hasCanvas: false,
          themePreference: pref,
          profileHydrated: hydrated,
          onSaveTheme: vi.fn(),
        }),
      { initialProps: { hydrated: false, pref: 'light' } },
    );

    expect(result.current.isDark).toBe(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('tariffos-theme-preference')).toBe('dark');

    rerender({ hydrated: true, pref: 'dark' });
    expect(result.current.isDark).toBe(true);
    expect(window.localStorage.getItem('tariffos-theme-preference')).toBe('dark');
  });

  it('hydrates stored dark theme without SSR hydration mismatch when profileHydrated is false', () => {
    function ThemeToggleHarness() {
      const { isDark } = useWorkspaceShellLayout({
        activeThreadId: 't-1',
        hasCanvas: false,
        themePreference: 'light',
        profileHydrated: false,
        onSaveTheme: vi.fn(),
      });
      return <button type="button" aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} />;
    }

    window.localStorage.removeItem('tariffos-theme-preference');
    const serverHtml = renderToString(<ThemeToggleHarness />);
    expect(serverHtml).toContain('Cambiar a modo oscuro');

    const container = document.createElement('div');
    container.innerHTML = serverHtml;
    document.body.appendChild(container);
    window.localStorage.setItem('tariffos-theme-preference', 'dark');

    const onRecoverableError = vi.fn();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ThemeToggleHarness />, { onRecoverableError });
      });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(consoleError).not.toHaveBeenCalled();
      expect(container.querySelector('button')?.getAttribute('aria-label')).toBe('Cambiar a modo claro');
    } finally {
      consoleError.mockRestore();
      act(() => {
        root?.unmount();
      });
      container.remove();
      window.localStorage.removeItem('tariffos-theme-preference');
      document.documentElement.classList.remove('dark');
    }
  });
});
