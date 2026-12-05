'use client';

import { AlertCircle, Loader2, MessageCircle, Send } from 'lucide-react';
import { buildWhatsAppSupportUrl } from '@/lib/funnel/payment-methods';
import {
  SELECT_LEAD_INTENT_EVENT,
  useLeadCaptureForm,
} from '@/lib/funnel/use-lead-capture-form';
import { LeadCaptureSuccessCard } from '../molecules/LeadCaptureSuccessCard';
import {
  LeadContactInputsGrid,
  LeadIntentCheckboxes,
} from '../molecules/LeadContactFields';
import { LeadEnterpriseFields } from '../molecules/LeadEnterpriseFields';

export { SELECT_LEAD_INTENT_EVENT };

const BASE_INPUT_CLS =
  'w-full min-h-[48px] rounded-xl border bg-surface-input px-3.5 text-sm text-ink-primary placeholder:text-ink-subtle outline-2 outline-transparent -outline-offset-2 focus-visible:outline-accent-brand transition-colors';

function fieldInputClass(hasError?: string): string {
  return `${BASE_INPUT_CLS} ${
    hasError ? 'border-[var(--color-error)]' : 'border-border-strong/70 hover:border-ink-muted'
  }`;
}

export function LandingLeadCaptureSection({
  defaultCountry = 'VE',
  landingPath = '/',
}: {
  defaultCountry?: string;
  landingPath?: string;
} = {}) {
  const form = useLeadCaptureForm(defaultCountry, landingPath);
  const whatsAppUrl = buildWhatsAppSupportUrl(
    'Hola, quiero agendar una demo o activar Haforis Venezuela.',
  );
  const submitLabel = form.submitting
    ? 'Enviando…'
    : form.showEnterpriseFields && !form.values.intents.includes('demo')
      ? 'Solicitar cotización Enterprise'
      : 'Solicitar contacto';

  return (
    <section
      id="contacto"
      className="py-[var(--section-gap-s)] bg-surface-app haforis-band-lit border-t border-border-hairline"
    >
      <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-8 xl:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="haforis-section-title text-ink-primary [text-wrap:balance]">
            ¿Necesitas una demo guiada o un plan a medida?
          </h2>
          <p className="text-base text-ink-secondary leading-relaxed max-w-[46ch]">
            Probamos Haforis en vivo con una factura real de tu operación o cotizamos tu despliegue Enterprise en menos de 24 horas hábiles.
          </p>
          <div className="pt-2 flex flex-col items-start gap-2.5 text-sm text-ink-muted">
            {whatsAppUrl ? (
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 font-semibold text-accent-ink hover:underline underline-offset-4 whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Escribir por WhatsApp Comercial</span>
              </a>
            ) : null}
            <span>
              Correo directo:{' '}
              <a
                href="mailto:soporte@haforis.com"
                className="font-semibold text-ink-primary hover:text-accent-ink underline-offset-4 hover:underline"
              >
                soporte@haforis.com
              </a>
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 haforis-surface-lit rounded-xl border border-border-subtle p-6 sm:p-8 min-w-0">
          {form.submittedEmail ? (
            <LeadCaptureSuccessCard
              submittedEmail={form.submittedEmail}
              intents={form.values.intents}
              onReset={form.resetForm}
            />
          ) : (
            <form noValidate onSubmit={(e) => void form.handleSubmit(e)} className="space-y-4 text-xs">
              <LeadIntentCheckboxes
                selectedIntents={form.values.intents}
                error={form.fieldErrors.intents}
                onToggleIntent={form.toggleIntent}
              />
              <LeadContactInputsGrid
                values={form.values}
                fieldErrors={form.fieldErrors}
                inputClass={fieldInputClass}
                onChangeField={form.updateField}
                onBlurField={form.validateSingleField}
              />
              {form.showEnterpriseFields ? (
                <LeadEnterpriseFields
                  values={form.values}
                  fieldErrors={form.fieldErrors}
                  inputClass={fieldInputClass}
                  onChangeField={form.updateField}
                  onToggleModule={form.toggleEnterpriseModule}
                  onBlurNotes={() => form.validateSingleField('notes')}
                />
              ) : null}
              {form.serverError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[var(--color-error-border)] bg-[var(--color-error-soft)] px-3 py-2 text-xs font-medium text-[var(--color-error)]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{form.serverError}</span>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-border-hairline">
                <button
                  type="submit"
                  disabled={form.submitting}
                  className="inline-flex items-center gap-2 rounded-full bg-accent-brand px-6 min-h-[48px] text-sm font-semibold text-ink-on-accent hover:bg-accent-brand-hover disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer transition-colors active:translate-y-px whitespace-nowrap"
                >
                  {form.submitting ? (
                    <Loader2 className="w-4 h-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{submitLabel}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
