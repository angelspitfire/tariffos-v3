'use client';

import { useState, type MouseEvent, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';

export interface HeroSpotlightFrameProps {
  children: ReactNode;
  className?: string;
}

export function HeroSpotlightFrame({ children, className }: HeroSpotlightFrameProps) {
  const prefersReducedMotion = useReducedMotion();
  const [pointer, setPointer] = useState({ x: 50, y: 20, rx: 0, ry: 0, active: false });

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    setPointer({
      x: Math.round(nx * 100),
      y: Math.round(ny * 100),
      rx: Number(((0.5 - ny) * 2.2).toFixed(2)),
      ry: Number(((nx - 0.5) * 2.4).toFixed(2)),
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setPointer((prev) => ({ ...prev, rx: 0, ry: 0, active: false }));
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={
        prefersReducedMotion
          ? undefined
          : {
              transform: `perspective(1200px) rotateX(${pointer.rx}deg) rotateY(${pointer.ry}deg)`,
              transition: pointer.active ? 'transform 120ms ease-out' : 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
            }
      }
      className={`relative overflow-hidden ${className ?? ''}`}
    >
      {!prefersReducedMotion ? (
        <div
          aria-hidden="true"
          style={{
            opacity: pointer.active ? 1 : 0,
            background: `radial-gradient(520px circle at ${pointer.x}% ${pointer.y}%, var(--spotlight-glow), transparent 62%)`,
            transition: 'opacity 300ms ease',
          }}
          className="pointer-events-none absolute inset-0 z-10"
        />
      ) : null}
      <div className="relative z-20">{children}</div>
    </div>
  );
}
