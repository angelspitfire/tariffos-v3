'use client';

import { useEffect, useState } from 'react';

const DESKTOP_BREAKPOINT_QUERY = '(min-width: 1024px)';

/** Returns `true` when the viewport is at or above the `lg` (1024px) breakpoint. */
export function useIsDesktopLg(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window === 'undefined'
      ? true
      : typeof window.matchMedia === 'function'
        ? window.matchMedia(DESKTOP_BREAKPOINT_QUERY).matches
        : window.innerWidth >= 1024,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(DESKTOP_BREAKPOINT_QUERY);
    setIsDesktop(mql.matches);
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}
