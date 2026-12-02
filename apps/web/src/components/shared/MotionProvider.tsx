'use client';

import { LazyMotion } from 'framer-motion';
import type { ReactNode } from 'react';

const loadMotionFeatures = () => import('framer-motion').then((mod) => mod.domMax);

/** Defers Framer Motion feature bundle loading outside the initial JS payload. */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <LazyMotion features={loadMotionFeatures}>{children}</LazyMotion>;
}
