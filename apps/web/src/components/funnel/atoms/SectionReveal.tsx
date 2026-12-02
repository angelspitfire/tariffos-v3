'use client';

import type { ReactNode } from 'react';
import { m, useReducedMotion } from 'framer-motion';

export interface SectionRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  variant?: 'rise' | 'scale' | 'glide';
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
      : variant === 'glide'
        ? { opacity: 0, y: 28, scale: 0.99 }
        : { opacity: 0, y: 20 };

  const visible =
    variant === 'rise'
      ? { opacity: 1, y: 0 }
      : { opacity: 1, y: 0, scale: 1 };

  return (
    <m.div
      initial={initial}
      whileInView={visible}
      viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </m.div>
  );
}
