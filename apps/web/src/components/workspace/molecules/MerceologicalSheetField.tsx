'use client';

import { useLayoutEffect, useRef, type ChangeEvent } from 'react';
import type { MerceologicalAttribute } from '@tariffos/shared-types';

const LONG_VALUE_THRESHOLD = 48;

export function MerceologicalSheetField({
  componentId,
  attr,
  value,
  spanFull,
  inputRef,
  onChange,
  onEnterSubmit,
}: {
  componentId: string;
  attr: MerceologicalAttribute;
  value: string;
  spanFull: boolean;
  inputRef?: (el: HTMLInputElement | HTMLTextAreaElement | null) => void;
  onChange: (nextValue: string) => void;
  onEnterSubmit: () => void;
}) {
  const isMissingCritical = attr.critical && !value.trim();
  const inputId = `${componentId}-${attr.key}`;
  const isLongValue = value.length > LONG_VALUE_THRESHOLD;
  const localRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const pendingSelectionRef = useRef<{ start: number; end: number } | null>(null);

  const setRefs = (el: HTMLInputElement | HTMLTextAreaElement | null) => {
    localRef.current = el;
    inputRef?.(el);
  };

  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current;
    const el = localRef.current;
    if (!pending || !el) return;
    pendingSelectionRef.current = null;
    el.focus();
    el.setSelectionRange(pending.start, pending.end);
  }, [isLongValue]);

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const nextValue = e.target.value;
    const nextIsLong = nextValue.length > LONG_VALUE_THRESHOLD;
    if (nextIsLong !== isLongValue && document.activeElement === e.target) {
      pendingSelectionRef.current = {
        start: e.target.selectionStart ?? nextValue.length,
        end: e.target.selectionEnd ?? nextValue.length,
      };
    }
    onChange(nextValue);
  };

  const fieldClasses = `rounded-lg border px-2.5 py-1.5 text-base sm:text-xs text-ink-primary transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
    isMissingCritical
      ? 'border-amber-500/60 bg-amber-500/5 focus:border-amber-500'
      : 'border-border-subtle bg-surface-input focus:border-accent-brand'
  }`;

  return (
    <label
      htmlFor={inputId}
      className={`flex flex-col gap-1 text-[11px] ${spanFull || isLongValue ? 'sm:col-span-2' : ''}`}
    >
      <span className="flex items-center justify-between font-medium text-ink-secondary">
        <span>{attr.label}</span>
        {isMissingCritical ? (
          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">Requerido</span>
        ) : null}
      </span>
      {isLongValue ? (
        <textarea
          ref={setRefs}
          id={inputId}
          name={attr.key}
          rows={2}
          value={value}
          placeholder={attr.placeholder}
          onChange={handleChange}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onEnterSubmit();
            }
          }}
          className={`${fieldClasses} resize-none leading-relaxed`}
        />
      ) : (
        <input
          ref={setRefs}
          id={inputId}
          name={attr.key}
          autoComplete="off"
          type="text"
          value={value}
          placeholder={attr.placeholder}
          onChange={handleChange}
          className={fieldClasses}
        />
      )}
    </label>
  );
}
