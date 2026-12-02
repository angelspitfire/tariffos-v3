'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export interface NcmDigitTickerProps {
  code: string;
  className?: string;
}

export function NcmDigitTicker({ code, className }: NcmDigitTickerProps) {
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(code);
  const prevCodeRef = useRef(code);

  useEffect(() => {
    if (prefersReducedMotion || prevCodeRef.current === code) {
      prevCodeRef.current = code;
      setDisplay(code);
      return;
    }

    prevCodeRef.current = code;
    let frame = 0;
    const totalFrames = 10;
    const timer = window.setInterval(() => {
      frame += 1;
      if (frame >= totalFrames) {
        setDisplay(code);
        window.clearInterval(timer);
        return;
      }
      const lockedChars = Math.floor((frame / totalFrames) * code.length);
      const next = code
        .split('')
        .map((ch, idx) => {
          if (ch === '.' || idx < lockedChars) return ch;
          return String((idx * 3 + frame * 7) % 10);
        })
        .join('');
      setDisplay(next);
    }, 24);

    return () => window.clearInterval(timer);
  }, [code, prefersReducedMotion]);

  return (
    <div aria-label={code} className={className}>
      {display}
    </div>
  );
}
