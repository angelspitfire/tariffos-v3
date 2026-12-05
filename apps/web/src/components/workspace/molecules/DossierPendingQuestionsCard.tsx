'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight, HelpCircle, PencilLine, Send } from 'lucide-react';
import type { TechnicalSpecItem } from './MerceologicalSpecsCard';

export interface DossierPendingQuestionsCardProps {
  questions: readonly string[];
  onSubmitAnswers?: (answers: TechnicalSpecItem[]) => void;
  embedded?: boolean;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onToggleExpanded?: () => void;
}

const ORIGIN_RE = /país de origen|pais de origen|\borigen\b/i;
const YES_NO_RE = /^(confirmar|verificar|indicar si|¿?aplica|¿?incluye|¿?contiene|¿?es\b|¿?cuenta con)/i;

function inferQuickOptions(question: string): readonly string[] | null {
  if (ORIGIN_RE.test(question)) {
    return ['China', 'Estados Unidos', 'Alemania', 'Colombia'];
  }
  if (YES_NO_RE.test(question.trim())) {
    return ['Sí', 'No'];
  }
  return null;
}

function PendingQuestionRow({
  idx,
  question,
  value,
  onChange,
}: {
  idx: number;
  question: string;
  value: string;
  onChange: (nextVal: string) => void;
}) {
  const quickOptions = inferQuickOptions(question);
  const [showCustom, setShowCustom] = useState(
    () => Boolean(value.trim() && quickOptions && !quickOptions.includes(value)),
  );
  const inputId = `dossier-pending-q-${idx}`;

  if (!quickOptions) {
    return (
      <div className="space-y-1">
        <label htmlFor={inputId} className="block text-xs font-medium text-ink-primary">
          {question}
        </label>
        <input
          id={inputId}
          type="text"
          autoComplete="off"
          value={value}
          placeholder="Escribir respuesta…"
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-border-subtle bg-surface-input px-2.5 py-1.5 text-xs text-ink-primary focus:border-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        />
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div id={`${inputId}-label`} className="text-xs font-medium text-ink-primary">
        {question}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {quickOptions.map((opt) => (
          <button
            key={opt}
            type="button"
            aria-pressed={value === opt}
            onClick={() => onChange(opt)}
            className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
              value === opt
                ? 'border-accent-brand bg-accent-brand text-white'
                : 'border-border-subtle bg-surface-panel text-ink-primary hover:border-accent-border hover:bg-accent-soft hover:text-accent-ink'
            }`}
          >
            {opt}
          </button>
        ))}
        <button
          type="button"
          aria-expanded={showCustom}
          onClick={() => setShowCustom((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-dashed border-border-subtle bg-transparent px-2.5 py-1 text-xs font-medium text-ink-muted transition-colors hover:border-accent-border hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        >
          <PencilLine className="h-3 w-3" aria-hidden="true" />
          Otro
        </button>
      </div>
      {showCustom ? (
        <input
          id={`${inputId}-custom`}
          type="text"
          autoComplete="off"
          aria-labelledby={`${inputId}-label`}
          value={value}
          placeholder="Especificar respuesta…"
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-border-subtle bg-surface-input px-2.5 py-1.5 text-xs text-ink-primary focus:border-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        />
      ) : null}
    </div>
  );
}

export function DossierPendingQuestionsCard({
  questions,
  onSubmitAnswers,
  embedded = false,
  defaultExpanded = true,
  expanded: controlledExpanded,
  onToggleExpanded,
}: DossierPendingQuestionsCardProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(defaultExpanded);
  const expanded = controlledExpanded ?? uncontrolledExpanded;

  if (questions.length === 0) return null;

  const toggleExpanded = () => {
    if (onToggleExpanded) {
      onToggleExpanded();
    } else {
      setUncontrolledExpanded((prev) => !prev);
    }
  };

  const answeredItems: TechnicalSpecItem[] = questions
    .map((q) => ({ key: q, value: (answers[q] ?? '').trim() }))
    .filter((item) => item.value.length > 0);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (answeredItems.length > 0) {
          onSubmitAnswers?.(answeredItems);
        }
      }}
      className={
        embedded
          ? 'border-l-2 border-l-amber-500/70 bg-amber-500/[0.04] px-5 py-3'
          : 'rounded-card border border-amber-500/35 bg-amber-500/8 p-4 shadow-xs'
      }
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={toggleExpanded}
        className="flex w-full cursor-pointer items-center justify-between gap-2 text-left focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Dudas por confirmar ({questions.length})</span>
        </span>
        <span className="font-mono text-[11px] text-ink-muted tabular-nums">
          {answeredItems.length}/{questions.length}
        </span>
      </button>

      {expanded ? (
        <>
          <div className="mt-3 space-y-3">
            {questions.map((question, idx) => (
              <PendingQuestionRow
                key={question}
                idx={idx}
                question={question}
                value={answers[question] ?? ''}
                onChange={(val) => setAnswers((prev) => ({ ...prev, [question]: val }))}
              />
            ))}
          </div>

          {onSubmitAnswers ? (
            <div className="mt-3 flex justify-end border-t border-amber-500/20 pt-2.5">
              <button
                type="submit"
                disabled={answeredItems.length === 0}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent-brand px-4 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-btn-lit)] transition-[background-color,box-shadow] hover:bg-accent-brand-hover hover:shadow-[var(--shadow-btn-lit-hover)] focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Responder y actualizar dictamen
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </form>
  );
}
