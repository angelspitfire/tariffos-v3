'use client';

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
  const fieldClasses = `rounded-lg border px-2.5 py-1.5 text-xs text-ink-primary transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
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
          ref={inputRef}
          id={inputId}
          name={attr.key}
          rows={2}
          value={value}
          placeholder={attr.placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onEnterSubmit();
            }
          }}
          className={`${fieldClasses} resize-none leading-relaxed`}
        />
      ) : (
        <input
          ref={inputRef}
          id={inputId}
          name={attr.key}
          autoComplete="off"
          type="text"
          value={value}
          placeholder={attr.placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={fieldClasses}
        />
      )}
    </label>
  );
}
