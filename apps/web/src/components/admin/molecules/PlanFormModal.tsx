'use client';

import { useEffect, useState, type FormEvent } from 'react';
import type { AdminPlanRecord } from '@tariffos/shared-types';
import { X } from 'lucide-react';
import {
  buildPlanPayload,
  createInitialPlanValues,
  type PlanFormValues,
} from '@/lib/admin/plan-form-state';

export interface PlanFormModalProps {
  initial?: AdminPlanRecord | null;
  onClose: () => void;
  onSaved: (plan: AdminPlanRecord) => void;
}

const INPUT_CLS =
  'w-full rounded-xl border border-border-strong bg-surface-input px-3 py-2 text-xs text-ink-primary focus:border-accent-brand focus:outline-none focus:ring-2 focus:ring-accent-soft';

function PlanFormCheckboxes({
  values,
  onChange,
}: {
  values: PlanFormValues;
  onChange: <K extends keyof PlanFormValues>(key: K, val: PlanFormValues[K]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-border-hairline bg-surface-muted/40 px-3.5 py-2.5">
      <label className="inline-flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={values.isPublic} onChange={(e) => onChange('isPublic', e.target.checked)} />
        <span className="text-ink-primary font-medium">Visible al público</span>
      </label>
      <label className="inline-flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={values.annualOnly} onChange={(e) => onChange('annualOnly', e.target.checked)} />
        <span className="text-ink-primary font-medium">Solo anual</span>
      </label>
      <label className="inline-flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={values.allowOverage} onChange={(e) => onChange('allowOverage', e.target.checked)} />
        <span className="text-ink-primary font-medium">Permitir overage (${values.overagePrice}/extra)</span>
      </label>
    </div>
  );
}

export function PlanFormModal({ initial, onClose, onSaved }: PlanFormModalProps) {
  const isEdit = Boolean(initial);
  const [values, setValues] = useState<PlanFormValues>(() => createInitialPlanValues(initial));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const setField = <K extends keyof PlanFormValues>(key: K, val: PlanFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: val }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const url = isEdit && initial ? `/api/admin/plans/${initial.id}` : '/api/admin/plans';
      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPlanPayload(values, isEdit)),
      });
      const json = (await res.json()) as { plan?: AdminPlanRecord; error?: string };
      if (!res.ok || !json.plan) {
        setError(json.error ?? 'No se pudo guardar el plan');
        return;
      }
      onSaved(json.plan);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-form-modal-title"
        className="flex w-full max-w-2xl max-h-[88vh] flex-col overflow-hidden rounded-2xl border border-border-subtle bg-surface-panel shadow-2xl text-xs"
      >
        <div className="flex items-center justify-between border-b border-border-hairline px-5 py-3.5 shrink-0">
          <div>
            <h2 id="plan-form-modal-title" className="text-sm font-bold text-ink-primary">
              {isEdit && initial ? `Editar plan: ${initial.displayName}` : 'Crear nuevo plan'}
            </h2>
            {isEdit && initial ? (
              <p className="text-[11px] font-mono text-ink-subtle">{initial.name}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-hover hover:text-ink-primary cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          <section className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Identidad</h3>
            <div className={`grid grid-cols-1 gap-3 ${!isEdit ? 'sm:grid-cols-2' : ''}`}>
              {!isEdit ? (
                <label className="block space-y-1">
                  <span className="font-semibold text-ink-secondary">Slug identificador</span>
                  <input required value={values.name} onChange={(e) => setField('name', e.target.value)} placeholder="ej. broker-vip" className={`${INPUT_CLS} font-mono`} />
                </label>
              ) : null}
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">Nombre visible</span>
                <input required value={values.displayName} onChange={(e) => setField('displayName', e.target.value)} placeholder="Broker VIP" className={INPUT_CLS} />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold text-ink-secondary">Descripción corta</span>
              <textarea rows={2} value={values.description} onChange={(e) => setField('description', e.target.value)} className={INPUT_CLS} />
            </label>
          </section>

          <section className="space-y-3 border-t border-border-hairline pt-4">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Precios y cupos</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">Mensual ($)</span>
                <input type="number" min={0} step="0.01" value={values.basePrice} onChange={(e) => setField('basePrice', e.target.value)} className={`${INPUT_CLS} font-mono`} />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">Anual ($)</span>
                <input type="number" min={0} step="0.01" value={values.annualPriceUsd} onChange={(e) => setField('annualPriceUsd', e.target.value)} className={`${INPUT_CLS} font-mono`} />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">Clasificaciones / mes</span>
                <input type="number" min={0} required value={values.classificationLimit} onChange={(e) => setField('classificationLimit', e.target.value)} className={`${INPUT_CLS} font-mono`} />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">Máx. usuarios por cuenta</span>
                <input type="number" min={1} value={values.maxUsers} onChange={(e) => setField('maxUsers', e.target.value)} className={`${INPUT_CLS} font-mono`} />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">Cupos globales (opcional)</span>
                <input type="number" min={1} placeholder="Sin límite" value={values.maxTrialSeats} onChange={(e) => setField('maxTrialSeats', e.target.value)} className={`${INPUT_CLS} font-mono`} />
              </label>
            </div>
          </section>

          <section className="space-y-3 border-t border-border-hairline pt-4">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Visibilidad y beneficios</h3>
            <PlanFormCheckboxes values={values} onChange={setField} />
            {values.allowOverage ? (
              <label className="block space-y-1">
                <span className="font-semibold text-ink-secondary">Tarifa overage ($)</span>
                <input type="number" min={0} step="0.01" value={values.overagePrice} onChange={(e) => setField('overagePrice', e.target.value)} className={`${INPUT_CLS} font-mono`} />
              </label>
            ) : null}
            <label className="block space-y-1">
              <span className="font-semibold text-ink-secondary">Beneficios (uno por línea)</span>
              <textarea rows={4} value={values.featuresText} onChange={(e) => setField('featuresText', e.target.value)} className={INPUT_CLS} />
            </label>
          </section>

          {error ? <p role="alert" className="text-rose-600 dark:text-rose-400 font-medium">{error}</p> : null}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border-hairline bg-surface-muted/30 px-5 py-3 shrink-0">
          <button type="button" onClick={onClose} className="px-3.5 py-2 rounded-xl border border-border-strong text-ink-secondary hover:bg-surface-hover cursor-pointer">
            Cancelar
          </button>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-accent-brand text-white font-semibold hover:bg-accent-brand-hover disabled:opacity-50 cursor-pointer">
            {saving ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Crear plan'}
          </button>
        </div>
      </form>
    </div>
  );
}
