'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  formatLeadNotesPayload,
  hasLeadFormErrors,
  validateLeadForm,
  type LeadFieldErrors,
  type LeadFormValues,
  type LeadInquiryIntent,
} from '@/lib/funnel/lead-form-validation';

export const SELECT_LEAD_INTENT_EVENT = 'tariffos:select-lead-intent';

const INITIAL_VALUES: LeadFormValues = {
  intents: ['demo'],
  name: '',
  company: '',
  email: '',
  phone: '',
  country: 'VE',
  volume: '2,500-5,000/mes',
  enterpriseTeam: '10-25 usuarios',
  enterpriseModules: ['Carga inicial catálogo SKU'],
  notes: '',
};

async function submitLeadRequest(params: {
  values: LeadFormValues;
  defaultCountry: string;
  landingPath: string;
  showEnterpriseFields: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { values, defaultCountry, landingPath, showEnterpriseFields } = params;
  try {
    const res = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: values.email.trim(),
        name: values.name.trim(),
        company: values.company.trim(),
        phone: values.phone.trim() || undefined,
        country: showEnterpriseFields
          ? values.country.trim().toUpperCase() || defaultCountry
          : defaultCountry,
        volume: showEnterpriseFields ? values.volume : undefined,
        notes: formatLeadNotesPayload({
          intents: values.intents,
          enterpriseTeam: showEnterpriseFields ? values.enterpriseTeam : undefined,
          enterpriseModules: showEnterpriseFields ? values.enterpriseModules : undefined,
          notes: values.notes,
        }),
        source: 'landing_contact_form',
        landingPath,
      }),
    });
    const json = (await res.json()) as { error?: string };
    return res.ok
      ? { ok: true }
      : { ok: false, error: json.error ?? 'No pudimos registrar tu solicitud. Verifica los datos.' };
  } catch {
    return {
      ok: false,
      error: 'No pudimos conectar con el servidor. Intenta de nuevo en unos segundos.',
    };
  }
}

/** State, validation, intent prefill subscription, and submission for LandingLeadCaptureSection. */
export function useLeadCaptureForm(defaultCountry = 'VE', landingPath = '/') {
  const [values, setValues] = useState<LeadFormValues>(() => ({
    ...INITIAL_VALUES,
    country: defaultCountry,
  }));
  const [fieldErrors, setFieldErrors] = useState<LeadFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const showEnterpriseFields = values.intents.includes('enterprise');

  useEffect(() => {
    const urlIntent = new URLSearchParams(window.location.search).get('intent');
    if (urlIntent === 'enterprise' || urlIntent === 'demo') {
      setValues((prev) => ({ ...prev, intents: [urlIntent] }));
    }
    const onSelectIntent = (event: Event) => {
      const raw = (event as CustomEvent<LeadInquiryIntent | { intent: LeadInquiryIntent; notes?: string }>).detail;
      const intent = typeof raw === 'string' ? raw : raw?.intent;
      if (intent !== 'demo' && intent !== 'enterprise') return;
      const prefilledNotes = typeof raw === 'object' ? raw.notes : undefined;
      setSubmittedEmail(null);
      setFieldErrors({});
      setServerError(null);
      setValues((prev) => {
        const existing = prev.notes.trim();
        const nextNotes = !prefilledNotes
          ? prev.notes
          : existing.length === 0
            ? prefilledNotes
            : existing.includes(prefilledNotes)
              ? prev.notes
              : `${existing}\n${prefilledNotes}`;
        return { ...prev, intents: [intent], notes: nextNotes };
      });
    };
    window.addEventListener(SELECT_LEAD_INTENT_EVENT, onSelectIntent);
    return () => window.removeEventListener(SELECT_LEAD_INTENT_EVENT, onSelectIntent);
  }, []);

  const updateField = <K extends keyof LeadFormValues>(key: K, nextValue: LeadFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: nextValue }));
    if (key in fieldErrors) setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    if (serverError) setServerError(null);
  };

  const toggleIntent = (intentId: LeadInquiryIntent) => {
    setValues((prev) => ({
      ...prev,
      intents: prev.intents.includes(intentId)
        ? prev.intents.filter((id) => id !== intentId)
        : [...prev.intents, intentId],
    }));
    if (fieldErrors.intents) setFieldErrors((prev) => ({ ...prev, intents: undefined }));
    if (serverError) setServerError(null);
  };

  const toggleEnterpriseModule = (moduleId: string) => {
    setValues((prev) => ({
      ...prev,
      enterpriseModules: prev.enterpriseModules.includes(moduleId)
        ? prev.enterpriseModules.filter((m) => m !== moduleId)
        : [...prev.enterpriseModules, moduleId],
    }));
    if (serverError) setServerError(null);
  };

  const validateSingleField = (key: keyof LeadFieldErrors) => {
    const nextErrors = validateLeadForm(values);
    setFieldErrors((prev) => ({ ...prev, [key]: nextErrors[key] }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const formEl = e.currentTarget instanceof HTMLFormElement ? e.currentTarget : null;
    const errors = validateLeadForm(values);
    setFieldErrors(errors);
    if (hasLeadFormErrors(errors)) {
      if (formEl) {
        const firstErrorKey = (['name', 'company', 'email', 'phone', 'notes'] as const).find(
          (key) => Boolean(errors[key]),
        );
        if (firstErrorKey) {
          formEl.querySelector<HTMLElement>(`[name="${firstErrorKey}"]`)?.focus();
        } else if (errors.intents) {
          formEl.querySelector<HTMLElement>('input[type="checkbox"]')?.focus();
        }
      }
      return;
    }
    setSubmitting(true);
    setServerError(null);
    const result = await submitLeadRequest({ values, defaultCountry, landingPath, showEnterpriseFields });
    setSubmitting(false);
    if (!result.ok) setServerError(result.error);
    else setSubmittedEmail(values.email.trim());
  };

  const resetForm = () => {
    setSubmittedEmail(null);
    setValues({ ...INITIAL_VALUES, country: defaultCountry });
    setFieldErrors({});
    setServerError(null);
  };

  return {
    values, fieldErrors, submitting, submittedEmail, serverError, showEnterpriseFields,
    updateField, toggleIntent, toggleEnterpriseModule, validateSingleField, handleSubmit, resetForm,
  };
}
