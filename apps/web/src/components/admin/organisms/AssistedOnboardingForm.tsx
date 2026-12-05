'use client';

import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Building2, Sparkles, User } from 'lucide-react';
import type { AdminPlanRecord } from '@tariffos/shared-types';
import { FunnelCard } from '@/components/funnel/atoms/FunnelCard';
import { useFetchResource } from '@/lib/use-fetch-resource';
import { ONBOARDING_COUNTRY_OPTIONS, parseActiveAdminPlans } from '@/lib/admin/onboarding-options';
import { OnboardingBillingSection } from '../molecules/OnboardingBillingSection';
import { OnboardingSuccessCard } from '../molecules/OnboardingSuccessCard';

const EMPTY_PLANS: AdminPlanRecord[] = [];

export function AssistedOnboardingForm() {
  const searchParams = useSearchParams();
  const { data: fetchedPlans } = useFetchResource('/api/admin/plans', parseActiveAdminPlans);
  const plans = fetchedPlans ?? EMPTY_PLANS;
  const [companyName, setCompanyName] = useState(() => searchParams.get('company') ?? '');
  const [taxId, setTaxId] = useState('');
  const [countryCode, setCountryCode] = useState(
    () => (searchParams.get('country') || 'VE').trim().toUpperCase().slice(0, 2),
  );
  const [ownerName, setOwnerName] = useState(() => searchParams.get('name') ?? '');
  const [ownerEmail, setOwnerEmail] = useState(() => searchParams.get('email') ?? '');
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [billingStatus, setBillingStatus] = useState<'TRIALING' | 'ACTIVE'>('ACTIVE');
  const [billingLimit, setBillingLimit] = useState('');
  const [sendInviteEmail, setSendInviteEmail] = useState(true);
  const [leadId, setLeadId] = useState(() => searchParams.get('leadId') ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdTenant, setCreatedTenant] = useState<{ id: string; name: string } | null>(null);

  const defaultPlanId =
    plans.find((p) => p.id === 'pilot' || p.name === 'pilot')?.id ?? plans[0]?.id ?? 'pilot';
  const planId =
    selectedPlanId && plans.some((p) => p.id === selectedPlanId) ? selectedPlanId : defaultPlanId;

  const hasCustomCountry =
    Boolean(countryCode) && !ONBOARDING_COUNTRY_OPTIONS.some((c) => c.code === countryCode);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/tenants/onboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: companyName.trim(),
          taxId: taxId.trim() || undefined,
          countryCode: countryCode.trim().toUpperCase(),
          ownerName: ownerName.trim(),
          ownerEmail: ownerEmail.trim(),
          planId,
          billingStatus,
          billingLimit: billingLimit ? Number(billingLimit) : undefined,
          sendInviteEmail,
          leadId: leadId || undefined,
        }),
      });
      const json = (await res.json()) as { tenant?: { id: string; name: string }; error?: string };
      if (!res.ok || !json.tenant) {
        setError(json.error ?? 'Error en onboarding asistido');
        return;
      }
      setCreatedTenant(json.tenant);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de red al crear el tenant');
    } finally {
      setSaving(false);
    }
  };

  if (createdTenant) {
    return (
      <OnboardingSuccessCard
        tenant={createdTenant}
        onReset={() => {
          setCreatedTenant(null);
          setCompanyName('');
          setTaxId('');
          setOwnerEmail('');
          setOwnerName('');
          setBillingLimit('');
          setLeadId('');
          setError(null);
        }}
      />
    );
  }

  const inputCls = 'w-full rounded-lg border border-border-strong bg-surface-input px-3 py-2 text-ink-primary';

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-lg font-bold text-ink-primary">Onboarding Asistido de Cliente</h1>
        <p className="text-xs text-ink-muted">
          Crea el workspace de la empresa, asigna su plan y envía la invitación de acceso al propietario.
        </p>
      </div>

      {leadId ? (
        <div className="flex items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs text-accent-ink">
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Convirtiendo lead <code className="font-mono font-semibold">{leadId}</code> — al crear el tenant se marcará como convertido.
          </span>
        </div>
      ) : null}

      <FunnelCard padding="p-5">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <fieldset className="space-y-3">
            <legend className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
              <Building2 className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
              <span>1. Datos de la empresa</span>
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block space-y-1 sm:col-span-2">
                <span className="font-semibold text-ink-secondary">Empresa / Agencia *</span>
                <input required value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Aduanas del Caribe C.A." className={inputCls} />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">País de operación *</span>
                <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className={inputCls}>
                  {ONBOARDING_COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>{c.label}</option>
                  ))}
                  {hasCustomCountry ? <option value={countryCode}>{countryCode}</option> : null}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">RIF / Tax ID (opcional)</span>
                <input value={taxId} onChange={(e) => setTaxId(e.target.value)} placeholder="J-30192837-4" className={`${inputCls} font-mono`} />
              </label>
            </div>
          </fieldset>

          <fieldset className="space-y-3 pt-4 border-t border-border-hairline">
            <legend className="flex items-center gap-1.5 text-xs font-bold text-ink-primary">
              <User className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
              <span>2. Propietario y acceso</span>
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">Nombre completo *</span>
                <input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Carlos Mendoza" className={inputCls} />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">Correo electrónico *</span>
                <input type="email" required value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} placeholder="gerencia@aduanacaribe.ve" className={inputCls} />
              </label>
            </div>
            <label className="flex items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-subtle/50 p-3 text-xs cursor-pointer">
              <input type="checkbox" checked={sendInviteEmail} onChange={(e) => setSendInviteEmail(e.target.checked)} className="mt-0.5" />
              <span className="space-y-0.5">
                <span className="block font-semibold text-ink-primary">Enviar correo de invitación automáticamente</span>
                <span className="block text-[11px] text-ink-muted">
                  Recomendado. El propietario recibirá un enlace para activar su cuenta y entrar al workspace.
                </span>
              </span>
            </label>
          </fieldset>

          <OnboardingBillingSection
            plans={plans}
            planId={planId}
            billingStatus={billingStatus}
            billingLimit={billingLimit}
            inputCls={inputCls}
            onPlanChange={setSelectedPlanId}
            onBillingStatusChange={setBillingStatus}
            onBillingLimitChange={setBillingLimit}
          />

          {error ? <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p> : null}

          <div className="flex justify-end pt-2 border-t border-border-hairline text-xs">
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-accent-brand text-white font-semibold hover:bg-accent-brand-hover disabled:opacity-50 cursor-pointer">
              {saving ? 'Creando tenant...' : sendInviteEmail ? 'Crear tenant y enviar acceso' : 'Crear tenant sin enviar correo'}
            </button>
          </div>
        </form>
      </FunnelCard>
    </div>
  );
}
