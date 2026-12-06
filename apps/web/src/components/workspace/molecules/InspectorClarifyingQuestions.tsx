'use client';

import { useState } from 'react';
import { Loader2, PencilLine, RefreshCw } from 'lucide-react';
import { REVIEW_CONFIDENCE_THRESHOLD } from '@tariffos/agent/client';
import type { A2UIBatchItem } from '@tariffos/shared-types';

type ClarifyingQuestion = NonNullable<A2UIBatchItem['clarifyingQuestions']>[number];

const YES_NO_QUESTION_RE = /^(confirmar|verificar|indicar si)\b/i;

function resolveQuestionOptions(q: ClarifyingQuestion): readonly string[] | null {
  if (q.options && q.options.length > 0) return q.options;
  if (YES_NO_QUESTION_RE.test(q.question.trim())) return ['Sí', 'No'];
  return null;
}

function QuestionOptionChips({
  lineNumber,
  q,
  options,
  value,
  onChange,
}: {
  lineNumber: number;
  q: ClarifyingQuestion;
  options: readonly string[];
  value: string;
  onChange: (val: string) => void;
}) {
  const [showCustom, setShowCustom] = useState(false);

  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-ink-primary">{q.question}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            aria-pressed={value === opt}
            onClick={() => onChange(opt)}
            className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
              value === opt
                ? 'border-accent-brand bg-accent-brand text-white'
                : 'border-border-subtle bg-surface-panel text-ink-secondary hover:border-accent-border hover:bg-accent-soft hover:text-accent-ink'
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
          Otro / especificar
        </button>
      </div>
      {showCustom ? (
        <input
          id={`batch-q-${lineNumber}-${q.id}-custom`}
          name={`clarifying-${q.id}-custom`}
          type="text"
          value={value}
          placeholder="Especificar respuesta…"
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-border-strong bg-surface-input px-3 py-1.5 text-base sm:text-xs text-ink-primary focus:border-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
        />
      ) : null}
    </div>
  );
}

export function InspectorClarifyingQuestions({
  lineNumber,
  confidencePct,
  questions,
  answers,
  onChangeAnswer,
  onReclassify,
  isReclassifying = false,
}: {
  lineNumber: number;
  confidencePct?: number;
  questions: NonNullable<A2UIBatchItem['clarifyingQuestions']>;
  answers: Record<string, string>;
  onChangeAnswer: (qId: string, val: string) => void;
  onReclassify?: () => void;
  isReclassifying?: boolean;
}) {
  const hasAnyAnswer = Object.values(answers).some((v) => v.trim().length > 0);

  return (
    <div className="space-y-2.5 rounded-lg border border-amber-300/70 bg-amber-50/55 p-3 dark:border-amber-900/60 dark:bg-amber-950/20">
      <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
        {(confidencePct ?? 0) >= REVIEW_CONFIDENCE_THRESHOLD
          ? 'Confirmaciones puntuales para cerrar revisión'
          : 'Preguntas rápidas de desambiguación'}
      </div>
      {questions.map((q) => {
        const inputId = `batch-q-${lineNumber}-${q.id}`;
        const resolvedOptions = resolveQuestionOptions(q);
        if (resolvedOptions) {
          return (
            <QuestionOptionChips
              key={q.id}
              lineNumber={lineNumber}
              q={q}
              options={resolvedOptions}
              value={answers[q.id] ?? ''}
              onChange={(val) => onChangeAnswer(q.id, val)}
            />
          );
        }
        return (
          <div key={q.id} className="space-y-1">
            <label htmlFor={inputId} className="block text-xs font-medium text-ink-primary">
              {q.question}
            </label>
            <input
              id={inputId}
              name={`clarifying-${q.id}`}
              type="text"
              value={answers[q.id] ?? ''}
              onChange={(e) => onChangeAnswer(q.id, e.target.value)}
              className="w-full rounded-lg border border-border-strong bg-surface-input px-3 py-1.5 text-base sm:text-xs text-ink-primary focus:border-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
            />
          </div>
        );
      })}
      {onReclassify ? (
        <div className="flex justify-end border-t border-amber-300/50 pt-2 dark:border-amber-900/40">
          <button
            type="button"
            disabled={!hasAnyAnswer || isReclassifying}
            onClick={onReclassify}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-accent-brand px-3.5 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-btn-lit)] transition-[background-color,box-shadow] hover:bg-accent-brand-hover hover:shadow-[var(--shadow-btn-lit-hover)] focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            {isReclassifying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isReclassifying ? 'Re-clasificando…' : 'Re-clasificar con respuestas'}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
