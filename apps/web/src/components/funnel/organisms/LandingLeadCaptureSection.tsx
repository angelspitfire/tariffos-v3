'use client';

import { AlertCircle, MessageCircle, Send } from 'lucide-react';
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
  'w-full min-h-[44px] rounded-xl border bg-surface-input px-3 text-sm text-ink-primary placeholder:text-ink-subtle outline-2 outline-transparent -outline-offset-2 focus-visible:outline-accent-brand transition-colors';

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
    ? 'Enviando...'
    : form.showEnterpriseFields && !form.values.intents.includes('demo')
      ? 'Solicitar cotización Enterprise'
      : 'Solicitar contacto';

  return (
    <section id="contacto" className="py-20 sm:py-24">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h2 className="text-[clamp(2rem,3vw+0.8rem,3.25rem)] font-medium tracking-[-0.03em] text-ink-primary leading-[1.08] [text-wrap:balance] mx-auto">
            ¿Necesitas una demo guiada o un plan a medida para tu agencia?
          </h2>
          <p className="text-base text-ink-secondary leading-relaxed">
            Probamos Haforis en vivo con una factura real de tu operación o cotizamos tu despliegue Enterprise en menos de 24 horas hábiles.
          </p>
        </div>

        <div className="max-w-[820px] mx-auto rounded-[24px] border border-border-subtle bg-surface-panel p-6 sm:p-8 shadow-card">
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
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border-hairline">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                  {whatsAppUrl ? (
                    <a
                      href={whatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-accent-ink hover:underline underline-offset-4"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Escribir por WhatsApp Comercial
                    </a>
                  ) : null}
                  <span>
                    O escríbenos a{' '}
                    <a
                      href="mailto:soporte@tariffos.app"
                      className="font-semibold text-ink-primary hover:text-accent-ink underline-offset-4 hover:underline"
                    >
                      soporte@tariffos.app
                    </a>
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={form.submitting}
                  className="inline-flex items-center gap-2 rounded-full bg-accent-brand px-6 min-h-[44px] text-xs font-semibold text-white hover:bg-accent-brand-hover disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-accent-brand focus-visible:outline-offset-2 active:translate-y-px whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  {submitLabel}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
