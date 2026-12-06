'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { Check, ChevronDown, Globe } from 'lucide-react';
import type { JurisdictionConfig } from '@tariffos/shared-types';
import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';

export function JurisdictionPopoverSelector({
  jurisdiction,
  onChangeJurisdiction,
}: {
  jurisdiction: JurisdictionConfig;
  onChangeJurisdiction: (jurisdictionId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const jurRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      if (jurRef.current && !jurRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  return (
    <div ref={jurRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Jurisdicción aduanera: ${jurisdiction.country} (${jurisdiction.authority})`}
        className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-border-subtle bg-surface-panel px-3 py-1.5 text-xs text-ink-secondary transition-colors hover:border-accent-brand hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <Globe className="h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden="true" />
        <span className="truncate font-semibold text-ink-primary">{jurisdiction.country}</span>
        <span className="hidden truncate text-ink-muted md:inline">{jurisdiction.authority}</span>
        <ChevronDown className={`h-3 w-3 shrink-0 opacity-60 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open ? (
          <m.div
            key="jurisdiction-listbox"
            role="listbox"
            aria-label="Seleccionar jurisdicción aduanera"
            initial={reduceMotion ? false : { opacity: 0, y: -4, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4, scale: 0.96 }}
            transition={{ duration: reduceMotion ? 0 : 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="origin-top-left absolute top-full left-0 z-40 mt-1.5 w-72 rounded-card border border-border-subtle bg-surface-panel p-1.5 shadow-elev-2"
          >
            {JURISDICTIONS.map((item) => {
              const active = item.id === jurisdiction.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => { onChangeJurisdiction(item.id); setOpen(false); }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
                    active ? 'bg-accent-soft font-semibold text-accent-ink' : 'text-ink-secondary hover:bg-surface-hover hover:text-ink-primary'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink-primary">{item.country}</span>
                    <span className="block truncate text-[11px] text-ink-muted">{item.authority}</span>
                  </span>
                  {active ? <Check className="h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
