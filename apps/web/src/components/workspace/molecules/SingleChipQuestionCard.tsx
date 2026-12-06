'use client';

import { useState } from 'react';
import { PencilLine, Send } from 'lucide-react';
import type { A2UIQuestionnaireComponent } from '@tariffos/shared-types';

interface SingleChipQuestionCardProps {
  component: A2UIQuestionnaireComponent;
  field: A2UIQuestionnaireComponent['fields'][number];
  onSubmit: (answers: Record<string, string>) => void;
}

export function SingleChipQuestionCard({
  component,
  field,
  onSubmit,
}: SingleChipQuestionCardProps) {
  const [showCustom, setShowCustom] = useState(false);
  const [customValue, setCustomValue] = useState('');
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const options = field.options ?? [];
  const isSubmitted = submittedId === component.id;

  const triggerSubmit = (answers: Record<string, string>) => {
    if (isSubmitted) return;
    setSubmittedId(component.id);
    onSubmit(answers);
  };

  return (
    <div className="rounded-card border border-border-subtle border-t-2 border-t-accent-brand/85 bg-surface-panel p-4 shadow-[var(--shadow-workspace-card)]">
      <h3 className="text-xs font-semibold text-ink-primary">{component.title}</h3>
      <p className="mt-1 text-xs text-ink-secondary">
        {field.label}
        {field.unit ? <span className="ml-1 text-ink-muted">({field.unit})</span> : null}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            disabled={isSubmitted}
            onClick={() => triggerSubmit({ [field.id]: opt })}
            className="cursor-pointer rounded-full border border-border-subtle bg-surface-muted px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-accent-border hover:bg-accent-soft hover:text-accent-ink focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {opt}
          </button>
        ))}
        <button
          type="button"
          disabled={isSubmitted}
          aria-expanded={showCustom}
          onClick={() => setShowCustom((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-dashed border-border-subtle bg-transparent px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-accent-border hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        >
          <PencilLine className="h-3 w-3" aria-hidden="true" />
          Otro / especificar
        </button>
      </div>

      {showCustom ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = customValue.trim();
            if (trimmed) triggerSubmit({ [field.id]: trimmed });
          }}
          className="mt-3 flex items-center gap-2 border-t border-border-hairline pt-2.5"
        >
          <input
            id={`${component.id}-${field.id}-custom`}
            name={field.id}
            autoComplete="off"
            type="text"
            value={customValue}
            placeholder={field.placeholder ?? 'Especificar respuesta…'}
            onChange={(e) => setCustomValue(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-border-subtle bg-surface-input px-2.5 py-1.5 text-xs text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
          />
          <button
            type="submit"
            disabled={isSubmitted || !customValue.trim()}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-accent-brand px-3.5 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-btn-lit)] transition-[background-color,box-shadow] hover:bg-accent-brand-hover hover:shadow-[var(--shadow-btn-lit-hover)] focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            <Send className="h-3 w-3" aria-hidden="true" />
            Enviar
          </button>
        </form>
      ) : null}
    </div>
  );
}
