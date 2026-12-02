'use client';

import { REVIEW_CONFIDENCE_THRESHOLD } from '@tariffos/agent/client';
import type { A2UIBatchItem } from '@tariffos/shared-types';

export function InspectorClarifyingQuestions({
  lineNumber,
  confidencePct,
  questions,
  answers,
  onChangeAnswer,
}: {
  lineNumber: number;
  confidencePct?: number;
  questions: NonNullable<A2UIBatchItem['clarifyingQuestions']>;
  answers: Record<string, string>;
  onChangeAnswer: (qId: string, val: string) => void;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-amber-300/70 bg-amber-50/55 p-3 dark:border-amber-900/60 dark:bg-amber-950/20">
      <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
        {(confidencePct ?? 0) >= REVIEW_CONFIDENCE_THRESHOLD
          ? 'Confirmaciones puntuales para cerrar revisión'
          : 'Preguntas rápidas de desambiguación'}
      </div>
      {questions.map((q) => {
        const inputId = `batch-q-${lineNumber}-${q.id}`;
        const hasOptions = Boolean(q.options && q.options.length > 0);
        return (
          <div key={q.id} className="space-y-1">
            {hasOptions ? (
              <>
                <div className="text-xs font-medium text-ink-primary">{q.question}</div>
                <div className="flex flex-wrap gap-1.5">
                  {q.options?.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={answers[q.id] === opt}
                      onClick={() => onChangeAnswer(q.id, opt)}
                      className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none ${
                        answers[q.id] === opt
                          ? 'border-accent-brand bg-accent-soft font-semibold text-accent-ink'
                          : 'border-border-subtle bg-surface-panel text-ink-secondary hover:bg-surface-hover'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <label htmlFor={inputId} className="block text-xs font-medium text-ink-primary">{q.question}</label>
                <input
                  id={inputId}
                  name={`clarifying-${q.id}`}
                  type="text"
                  value={answers[q.id] ?? ''}
                  onChange={(e) => onChangeAnswer(q.id, e.target.value)}
                  className="w-full rounded-lg border border-border-strong bg-surface-input px-3 py-1.5 text-xs text-ink-primary focus:border-accent-brand focus-visible:ring-2 focus-visible:ring-accent-brand focus-visible:outline-none"
                />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
