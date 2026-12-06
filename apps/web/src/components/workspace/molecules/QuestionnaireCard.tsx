'use client';

import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { A2UIQuestionnaireComponent } from '@tariffos/shared-types';
import { SingleChipQuestionCard } from './SingleChipQuestionCard';

interface QuestionnaireCardProps {
  component: A2UIQuestionnaireComponent;
  onSubmit: (answers: Record<string, string>) => void;
}

const MAX_CHIP_OPTIONS = 5;

export function QuestionnaireCard({ component, onSubmit }: QuestionnaireCardProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const isSubmitted = submittedId === component.id;

  useEffect(() => {
    const isFinePointer =
      typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: fine)').matches);
    if (!isFinePointer || !formRef.current) return;
    const firstEmpty = component.fields.find((f) => !(answers[f.id] ?? '').trim());
    if (!firstEmpty) return;
    const target = formRef.current.querySelector<HTMLElement>(`[name="${firstEmpty.id}"]`);
    target?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Focus first empty input only when questionnaire card mounts/changes id
  }, [component.id]);

  if (component.fields.length === 0) return null;

  const firstField = component.fields[0];
  const firstOptions = firstField?.options ?? [];
  const isSingleChip =
    component.fields.length === 1 &&
    firstField?.fieldType === 'select' &&
    firstOptions.length > 0 &&
    firstOptions.length <= MAX_CHIP_OPTIONS;

  if (isSingleChip && firstField) {
    return <SingleChipQuestionCard component={component} field={firstField} onSubmit={onSubmit} />;
  }

  const total = component.fields.length;
  const completed = component.fields.filter((f) => (answers[f.id] ?? '').trim().length > 0).length;

  const setFieldValue = (fieldId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
  };

  const triggerSubmit = () => {
    if (isSubmitted || completed === 0) return;
    setSubmittedId(component.id);
    onSubmit(answers);
  };

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        triggerSubmit();
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && completed > 0) {
          e.preventDefault();
          triggerSubmit();
        }
      }}
      className="tos-msg-in rounded-card border border-border-subtle border-t-2 border-t-accent-brand/85 bg-surface-panel p-4 shadow-[var(--shadow-workspace-card)]"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-ink-primary">{component.title}</h3>
        <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-mono text-[11px] font-medium text-ink-secondary tabular-nums">
          {completed}/{total}
        </span>
      </div>

      <div className="mt-3 space-y-3">
        {component.fields.map((field) => {
          const value = answers[field.id] ?? '';
          const options = field.options ?? [];
          const useChips = field.fieldType === 'select' && options.length > 0 && options.length <= MAX_CHIP_OPTIONS;

          return (
            <div key={field.id} className="space-y-1.5">
              <label htmlFor={`${component.id}-${field.id}`} className="block text-xs font-medium text-ink-secondary">
                {field.label}
                {field.unit ? <span className="ml-1 text-ink-muted">({field.unit})</span> : null}
              </label>

              {useChips ? (
                <div data-field-id={field.id} className="flex flex-wrap gap-1.5">
                  {options.map((opt) => {
                    const active = value === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFieldValue(field.id, opt)}
                        aria-pressed={active}
                        className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
                          active
                            ? 'border-accent-brand bg-accent-brand text-white'
                            : 'border-border-subtle bg-surface-muted text-ink-primary hover:border-accent-border hover:bg-accent-soft'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              ) : field.fieldType === 'select' && options.length > MAX_CHIP_OPTIONS ? (
                <select
                  id={`${component.id}-${field.id}`}
                  name={field.id}
                  value={value}
                  onChange={(e) => setFieldValue(field.id, e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-surface-input px-2.5 py-1.5 text-xs text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
                >
                  <option value="" className="bg-surface-panel text-ink-primary">
                    Seleccionar…
                  </option>
                  {options.map((opt) => (
                    <option key={opt} value={opt} className="bg-surface-panel text-ink-primary">
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={`${component.id}-${field.id}`}
                  name={field.id}
                  autoComplete="off"
                  type={field.fieldType === 'number' ? 'number' : 'text'}
                  value={value}
                  placeholder={field.placeholder ?? 'Escribir respuesta…'}
                  onChange={(e) => setFieldValue(field.id, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.metaKey || e.ctrlKey) return;
                    const curIdx = component.fields.findIndex((f) => f.id === field.id);
                    const ordered = [
                      ...component.fields.slice(curIdx + 1),
                      ...component.fields.slice(0, curIdx),
                    ];
                    const nextEmpty = ordered.find((f) => !(answers[f.id] ?? '').trim());
                    if (!nextEmpty) return;
                    const nextTarget = formRef.current?.querySelector<HTMLElement>(
                      `[name="${nextEmpty.id}"], [data-field-id="${nextEmpty.id}"] button`,
                    );
                    if (!nextTarget) return;
                    e.preventDefault();
                    nextTarget.focus();
                  }}
                  className="w-full rounded-lg border border-border-subtle bg-surface-input px-2.5 py-1.5 text-xs text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
                />
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex justify-end border-t border-border-hairline pt-2.5">
        <button
          type="submit"
          disabled={isSubmitted || completed === 0}
          title="Enviar respuestas (Ctrl/⌘ + Enter)"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent-brand px-4 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-btn-lit)] transition-[background-color,box-shadow] hover:bg-accent-brand-hover hover:shadow-[var(--shadow-btn-lit-hover)] focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          Continuar
        </button>
      </div>
    </form>
  );
}
