'use client';

import type { ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface WorkspaceDialogShellProps {
  open: boolean;
  onClose: () => void;
  label: string;
  variant?: 'modal' | 'drawer';
  side?: 'left' | 'right';
  maxWidthClassName?: string;
  overlayClassName?: string;
  contentClassName?: string;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  onCloseAutoFocus?: (event: Event) => void;
  children: ReactNode;
}

/**
 * Accessible modal & side drawer primitive built on Radix UI Dialog.
 * Provides focus trapping, Escape/backdrop dismissal, overscroll containment,
 * and a `data-workspace-dialog="open"` marker used by global shortcut guards.
 */
export function WorkspaceDialogShell({
  open,
  onClose,
  label,
  variant = 'modal',
  side = 'right',
  maxWidthClassName,
  overlayClassName,
  contentClassName,
  onEscapeKeyDown,
  onCloseAutoFocus,
  children,
}: WorkspaceDialogShellProps) {
  const isDrawer = variant === 'drawer';
  const isLeftDrawer = isDrawer && side === 'left';
  const reduceMotion = useReducedMotion();
  const ease = [0.16, 1, 0.3, 1] as const;

  const drawerOffsetX = isLeftDrawer ? -24 : 24;
  const contentMotion = isDrawer
    ? {
        initial: reduceMotion ? false : { opacity: 0, x: drawerOffsetX },
        animate: { opacity: 1, x: 0 },
        exit: reduceMotion ? undefined : { opacity: 0, x: drawerOffsetX },
      }
    : {
        initial: reduceMotion ? false : { opacity: 0, scale: 0.97, x: '-50%', y: 'calc(-50% + 8px)' },
        animate: { opacity: 1, scale: 1, x: '-50%', y: '-50%' },
        exit: reduceMotion ? undefined : { opacity: 0, scale: 0.97, x: '-50%', y: 'calc(-50% + 8px)' },
      };

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <AnimatePresence>
        {open ? (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <m.div
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.16 }}
                className={cn(
                  'no-print fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[1px]',
                  isDrawer ? 'bg-slate-950/40' : 'bg-slate-950/50',
                  overlayClassName,
                )}
              />
            </Dialog.Overlay>
            <Dialog.Content
              asChild
              forceMount
              data-workspace-dialog="open"
              aria-modal="true"
              aria-label={label}
              aria-describedby={undefined}
              onEscapeKeyDown={onEscapeKeyDown}
              onCloseAutoFocus={onCloseAutoFocus}
              onPointerDownOutside={(event) => {
                const target = event.target as HTMLElement | null;
                if (target?.closest?.('[data-workspace-toast="true"]')) {
                  event.preventDefault();
                }
              }}
              onInteractOutside={(event) => {
                const target = event.target as HTMLElement | null;
                if (target?.closest?.('[data-workspace-toast="true"]')) {
                  event.preventDefault();
                }
              }}
            >
              <m.div
                {...contentMotion}
                transition={{ duration: reduceMotion ? 0 : 0.2, ease }}
                className={cn(
                  'no-print fixed z-50 flex flex-col overflow-hidden overscroll-contain border-border-subtle bg-surface-panel text-ink-primary shadow-elev-2 focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none',
                  isDrawer
                    ? isLeftDrawer
                      ? 'inset-y-0 left-0 h-full w-full max-w-md border-r'
                      : 'inset-y-0 right-0 h-full w-full max-w-md border-l'
                    : 'top-1/2 left-1/2 max-h-[88vh] w-[calc(100%-1.5rem)] rounded-surface border',
                  maxWidthClassName,
                  contentClassName,
                )}
              >
                <Dialog.Title className="sr-only">{label}</Dialog.Title>
                {children}
              </m.div>
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
