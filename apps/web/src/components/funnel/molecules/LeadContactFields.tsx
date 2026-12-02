'use client';

import { Check } from 'lucide-react';
import {
  LEAD_INTENT_OPTIONS,
  type LeadFieldErrors,
  type LeadFormValues,
  type LeadInquiryIntent,
} from '@/lib/funnel/lead-form-validation';

export function LeadIntentCheckboxes({
  selectedIntents,
  error,
  onToggleIntent,
}: {
  selectedIntents: readonly LeadInquiryIntent[];
  error?: string;
  onToggleIntent: (intentId: LeadInquiryIntent) => void;
}) {
  return (
    <fieldset className="space-y-1.5">
      <legend className="font-semibold text-ink-secondary">¿Qué necesitas? *</legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {LEAD_INTENT_OPTIONS.map((opt) => {
          const isSelected = selectedIntents.includes(opt.id);
          return (
            <label
              key={opt.id}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-brand has-[:focus-visible]:outline-offset-2 active:translate-y-px ${
                isSelected
                  ? 'border-accent-brand bg-accent-soft text-ink-primary'
                  : error
                    ? 'border-[var(--color-error)] bg-surface-muted text-ink-secondary hover:text-ink-primary'
                    : 'border-border-subtle bg-surface-muted text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <input type="checkbox" checked={isSelected} onChange={() => onToggleIntent(opt.id)} className="sr-only" />
              <span
                aria-hidden="true"
                className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                  isSelected
                    ? 'border-accent-brand bg-accent-brand text-white'
                    : 'border-border-strong bg-surface-input'
                }`}
              >
                {isSelected ? <Check className="w-3 h-3" /> : null}
              </span>
              <span>{opt.label}</span>
            </label>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="text-[11px] font-medium text-[var(--color-error)]">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

const LEAD_CONTACT_FIELDS = [
  { key: 'name', label: 'Nombre completo *', type: 'text', autoComplete: 'name', placeholder: 'Carlos Mendoza…', required: true, errId: 'lead-name-error' },
  { key: 'company', label: 'Empresa o agencia *', type: 'text', autoComplete: 'organization', placeholder: 'Aduanas del Caribe C.A.…', required: true, errId: 'lead-company-error' },
  { key: 'email', label: 'Correo electrónico *', type: 'email', autoComplete: 'email', placeholder: 'gerencia@agencia.ve…', required: true, errId: 'lead-email-error' },
  { key: 'phone', label: 'Teléfono / WhatsApp', type: 'tel', autoComplete: 'tel', placeholder: '+58 412 555 0199…', required: false, errId: 'lead-phone-error' },
] as const;

export function LeadContactInputsGrid({
  values,
  fieldErrors,
  inputClass,
  onChangeField,
  onBlurField,
}: {
  values: LeadFormValues;
  fieldErrors: LeadFieldErrors;
  inputClass: (hasError?: string) => string;
  onChangeField: <K extends keyof LeadFormValues>(key: K, val: LeadFormValues[K]) => void;
  onBlurField: (key: keyof LeadFieldErrors) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      {LEAD_CONTACT_FIELDS.map((field) => {
        const err = fieldErrors[field.key];
        return (
          <label key={field.key} className="block space-y-1">
            <span className="font-semibold text-ink-secondary">{field.label}</span>
            <input
              type={field.type}
              name={field.key}
              autoComplete={field.autoComplete}
              spellCheck={field.key === 'email' ? false : undefined}
              value={values[field.key]}
              onChange={(e) => onChangeField(field.key, e.target.value)}
              onBlur={() => onBlurField(field.key)}
              placeholder={field.placeholder}
              aria-required={field.required ? 'true' : undefined}
              aria-invalid={Boolean(err)}
              aria-describedby={err ? field.errId : undefined}
              className={inputClass(err)}
            />
            {err ? (
              <p id={field.errId} role="alert" className="text-[11px] font-medium text-[var(--color-error)]">
                {err}
              </p>
            ) : null}
          </label>
        );
      })}
    </div>
  );
}
