'use client';

import type { ReactNode } from 'react';
import { m, useReducedMotion } from 'framer-motion';

export interface SectionRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  variant?: 'rise' | 'scale';
}

export function SectionReveal({
  children,
  className,
  delay = 0,
  variant = 'rise',
}: SectionRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initial =
    variant === 'scale'
      ? { opacity: 0, y: 24, scale: 0.975 }
      : { opacity: 0, y: 20 };

  const visible =
    variant === 'scale'
      ? { opacity: 1, y: 0, scale: 1 }
      : { opacity: 1, y: 0 };

  return (
    <m.div
      initial={initial}
      whileInView={visible}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </m.div>
  );
}
