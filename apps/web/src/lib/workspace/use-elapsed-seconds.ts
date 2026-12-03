'use client';

import { useEffect, useRef, useState } from 'react';

/** Tracks elapsed whole seconds while a live agent turn is running, holding the final duration when settled. */
export function useElapsedSeconds(isRunning: boolean): number {
  const [elapsedSec, setElapsedSec] = useState(0);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isRunning) {
      startRef.current = null;
      return;
    }
    startRef.current = Date.now();
    const timer = window.setInterval(() => {
      if (startRef.current !== null) {
        setElapsedSec(Math.max(1, Math.floor((Date.now() - startRef.current) / 1000)));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  return elapsedSec;
}
