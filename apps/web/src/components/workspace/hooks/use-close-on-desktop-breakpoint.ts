'use client';

import { useEffect } from 'react';

const DESKTOP_BREAKPOINT_QUERY = '(min-width: 1024px)';

/** Closes a mobile-only overlay when the viewport reaches the `lg` breakpoint. */
export function useCloseOnDesktopBreakpoint(open: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!open || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(DESKTOP_BREAKPOINT_QUERY);
    if (mql.matches) {
      onClose();
      return;
    }
    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) onClose();
    };
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, [open, onClose]);
}
