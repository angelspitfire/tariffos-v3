'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { UserProfileSettings } from '@tariffos/shared-types';
import {
  getSystemPrefersDark,
  readStoredThemePreference,
  resolveThemeIsDark,
  subscribeStoredThemePreference,
  subscribeSystemPrefersDark,
  writeStoredThemePreference,
} from '@/lib/theme-storage';

const MIN_CHAT_PCT = 26;
const MAX_CHAT_PCT = 68;
const DEFAULT_CHAT_PCT = 40;
const DEFAULT_BATCH_CHAT_PCT = 30;
const KEYBOARD_STEP_PCT = 4;
const WIDE_VIEWPORT_PX = 1280;

const subscribeViewport = (listener: () => void) => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
};

const getWideViewportSnapshot = () =>
  typeof window === 'undefined' ? true : window.innerWidth >= WIDE_VIEWPORT_PX;

const getWideViewportServerSnapshot = () => true;

/** Manages responsive sidebar, split-pane resizing, theme toggle, and workspace modals. */
export function useWorkspaceShellLayout(params: {
  activeThreadId: string | null;
  hasCanvas: boolean;
  forceOpenCanvas?: boolean;
  isBatchCanvas?: boolean;
  autoOpenCanvas?: boolean;
  themePreference: UserProfileSettings['themePreference'];
  profileHydrated?: boolean;
  onSaveTheme: (theme: 'light' | 'dark') => void;
}) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [canvasFullscreen, setCanvasFullscreen] = useState(false);
  const [skuModalOpen, setSkuModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [filesPanelOpen, setFilesPanelOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<'chat' | 'canvas'>('chat');

  const splitWidthKey = `${params.activeThreadId ?? ''}:${params.isBatchCanvas ? 'batch' : 'std'}`;
  const defaultChatWidthPct = params.isBatchCanvas ? DEFAULT_BATCH_CHAT_PCT : DEFAULT_CHAT_PCT;
  const [chatWidthState, setChatWidthState] = useState<{ key: string; value: number } | null>(null);
  const chatWidthPct =
    chatWidthState?.key === splitWidthKey ? chatWidthState.value : defaultChatWidthPct;

  const setChatWidthPct = useCallback(
    (next: number | ((prev: number) => number)) => {
      setChatWidthState((prev) => {
        const current = prev?.key === splitWidthKey ? prev.value : defaultChatWidthPct;
        return {
          key: splitWidthKey,
          value: typeof next === 'function' ? next(current) : next,
        };
      });
    },
    [splitWidthKey, defaultChatWidthPct],
  );

  const canvasContextKey = `${params.activeThreadId ?? ''}:${params.hasCanvas ? '1' : '0'}:${params.autoOpenCanvas === false ? '0' : '1'}`;
  const defaultDismissed = params.autoOpenCanvas === false;
  const [dismissedState, setDismissedState] = useState<{ key: string; value: boolean } | null>(null);
  const canvasDismissed =
    dismissedState?.key === canvasContextKey ? dismissedState.value : defaultDismissed;

  const setCanvasDismissed = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setDismissedState((prev) => {
        const current = prev?.key === canvasContextKey ? prev.value : defaultDismissed;
        return {
          key: canvasContextKey,
          value: typeof next === 'function' ? next(current) : next,
        };
      });
    },
    [canvasContextKey, defaultDismissed],
  );

  const showCanvas = (params.hasCanvas && !canvasDismissed) || Boolean(params.forceOpenCanvas);
  const isWideViewport = useSyncExternalStore(subscribeViewport, getWideViewportSnapshot, getWideViewportServerSnapshot);
  const sidebarContextKey = `${canvasContextKey}:${showCanvas ? 'c1' : 'c0'}:${isWideViewport ? 'w' : 'n'}:${canvasFullscreen ? 'f1' : 'f0'}`;
  const defaultSidebarOpen = !canvasFullscreen && !(showCanvas && !isWideViewport);
  const [sidebarState, setSidebarState] = useState<{ key: string; value: boolean } | null>(null);
  const sidebarOpen =
    sidebarState?.key === sidebarContextKey ? sidebarState.value : defaultSidebarOpen;

  const setSidebarOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setSidebarState((prev) => {
        const current = prev?.key === sidebarContextKey ? prev.value : defaultSidebarOpen;
        return {
          key: sidebarContextKey,
          value: typeof next === 'function' ? next(current) : next,
        };
      });
    },
    [sidebarContextKey, defaultSidebarOpen],
  );

  const systemDark = useSyncExternalStore(subscribeSystemPrefersDark, getSystemPrefersDark, () => false);
  const storedThemePref = useSyncExternalStore(subscribeStoredThemePreference, readStoredThemePreference, () => null);
  const isProfileHydrated = params.profileHydrated !== false;
  const effectiveThemePref = isProfileHydrated ? params.themePreference : (storedThemePref ?? params.themePreference);
  const [themeOverride, setThemeOverride] = useState<{ base: UserProfileSettings['themePreference']; dark: boolean } | null>(null);
  const resolvedDark = resolveThemeIsDark(effectiveThemePref, systemDark);
  const isDark = themeOverride?.base === effectiveThemePref ? themeOverride.dark : resolvedDark;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    if (isProfileHydrated) {
      writeStoredThemePreference(params.themePreference);
    }
  }, [isDark, isProfileHydrated, params.themePreference]);

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    const nextPref = nextDark ? 'dark' : 'light';
    const apply = () => {
      setThemeOverride({ base: params.themePreference, dark: nextDark });
      document.documentElement.classList.toggle('dark', nextDark);
      writeStoredThemePreference(nextPref);
      params.onSaveTheme(nextPref);
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (typeof doc.startViewTransition === 'function' && !reduceMotion) {
      doc.startViewTransition(apply);
      return;
    }
    apply();
  };

  const handleStartResize = (event: React.PointerEvent<HTMLElement>) => {
    event.preventDefault();
    const container = event.currentTarget.closest<HTMLElement>('[data-workspace-split-row="true"]') ?? event.currentTarget.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    const onMove = (e: PointerEvent) => {
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setChatWidthPct(Math.max(MIN_CHAT_PCT, Math.min(MAX_CHAT_PCT, pct)));
    };
    const onUp = () => {
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleResizeKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setChatWidthPct((prev) => Math.max(MIN_CHAT_PCT, prev - KEYBOARD_STEP_PCT));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setChatWidthPct((prev) => Math.min(MAX_CHAT_PCT, prev + KEYBOARD_STEP_PCT));
    }
  };

  return {
    sidebarOpen, setSidebarOpen, mobileDrawerOpen, setMobileDrawerOpen,
    canvasDismissed, setCanvasDismissed, canvasFullscreen, setCanvasFullscreen,
    skuModalOpen, setSkuModalOpen, settingsModalOpen, setSettingsModalOpen,
    filesPanelOpen, setFilesPanelOpen, analyticsOpen, setAnalyticsOpen,
    mobilePane, setMobilePane, chatWidthPct, isDark, showCanvas,
    handleToggleTheme, handleStartResize, handleResizeKeyDown,
  };
}
