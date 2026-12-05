'use client';

import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import type { WorkspaceToast } from '@/lib/workspace/types';

const NOOP_SUBSCRIBE = () => () => {};
const getClientMounted = () => true;
const getServerMounted = () => false;

export interface WorkspaceToastState extends WorkspaceToast {
  actionLabel?: string;
  onAction?: () => void;
}

export interface WorkspaceToastBannerProps {
  toast: WorkspaceToastState | null;
}

/**
 * Floating status toast rendered via `document.body` portal at `--z-toast` (500)
 * with `pointer-events-auto` so Undo actions stay clickable even over open Radix modals.
 */
export function WorkspaceToastBanner({ toast }: WorkspaceToastBannerProps) {
  const mounted = useSyncExternalStore(NOOP_SUBSCRIBE, getClientMounted, getServerMounted);
  const reduceMotion = useReducedMotion();

  const content = (
    <AnimatePresence>
      {toast ? (
        <m.output
          key={toast.id ?? toast.title}
          aria-live="polite"
          data-workspace-toast="true"
          style={{ pointerEvents: 'auto' }}
          initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: 8, scale: 0.97 }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="no-print pointer-events-auto fixed right-4 bottom-[max(3.75rem,env(safe-area-inset-bottom))] z-[500] flex items-center gap-3 rounded-xl border border-border-subtle bg-surface-inverted px-3.5 py-2 text-xs font-medium text-ink-on-inverted shadow-lg lg:bottom-4"
        >
          <span>{toast.title}</span>
          {toast.actionLabel && toast.onAction ? (
            <button
              type="button"
              onClick={toast.onAction}
              className="tos-tactile cursor-pointer rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-ink-on-inverted hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            >
              {toast.actionLabel}
            </button>
          ) : null}
        </m.output>
      ) : null}
    </AnimatePresence>
  );

  return mounted && typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
