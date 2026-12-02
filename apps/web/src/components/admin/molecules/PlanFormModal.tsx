'use client';

import { useState, type FormEvent } from 'react';
import type { AdminPlanRecord } from '@tariffos/shared-types';
import { X } from 'lucide-react';

export interface PlanFormModalProps {
  initial?: AdminPlanRecord | null;
  onClose: () => void;
  onSaved: (plan: AdminPlanRecord) => void;
}

interface PlanFormValues {
  name: string;
  displayName: string;
  description: string;
  basePrice: string;
  annualPriceUsd: string;
  classificationLimit: string;
  maxUsers: string;
  overagePrice: string;
  allowOverage: boolean;
  isPublic: boolean;
  annualOnly: boolean;
  featuresText: string;
}

function createInitialPlanValues(initial?: AdminPlanRecord | null): PlanFormValues {
  return {
    name: initial?.name ?? '',
    displayName: initial?.displayName ?? '',
    description: initial?.description ?? '',
    basePrice: String(initial?.basePrice ?? 99),
    annualPriceUsd: String(initial?.annualPriceUsd ?? 990),
    classificationLimit: String(initial?.classificationLimit ?? 150),
    maxUsers: String(initial?.maxUsers ?? 3),
    overagePrice: String(initial?.overagePrice ?? 0),
    allowOverage: initial?.allowOverage ?? false,
    isPublic: initial?.isPublic ?? true,
    annualOnly: initial?.annualOnly ?? false,
    featuresText: (initial?.features ?? []).join('\n'),
  };
}

function buildPlanPayload(values: PlanFormValues, isEdit: boolean) {
  return {
    ...(isEdit ? {} : { name: values.name.trim().toLowerCase() }),
    displayName: values.displayName.trim(),
    description: values.description.trim() || undefined,
    basePrice: Number(values.basePrice),
    annualPriceUsd: Number(values.annualPriceUsd),
    annualOnly: values.annualOnly,
    classificationLimit: Number(values.classificationLimit),
    maxUsers: Number(values.maxUsers),
    overagePrice: Number(values.overagePrice),
    allowOverage: values.allowOverage,
    isPublic: values.isPublic,
    features: values.featuresText.split('\n').map((l) => l.trim()).filter(Boolean),
  };
}

const INPUT_CLS =
  'w-full rounded-lg border border-border-strong bg-surface-input px-3 py-2 text-ink-primary';

function PlanFormCheckboxes({
  values,
  onChange,
}: {
  values: PlanFormValues;
  onChange: <K extends keyof PlanFormValues>(key: K, val: PlanFormValues[K]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-4 pt-1">
      <label className="inline-flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={values.isPublic} onChange={(e) => onChange('isPublic', e.target.checked)} />
        <span className="text-ink-primary font-medium">Visible en landing pública</span>
      </label>
      <label className="inline-flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={values.allowOverage} onChange={(e) => onChange('allowOverage', e.target.checked)} />
        <span className="text-ink-primary font-medium">Permitir overage (${values.overagePrice}/extra)</span>
      </label>
      <label className="inline-flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={values.annualOnly} onChange={(e) => onChange('annualOnly', e.target.checked)} />
        <span className="text-ink-primary font-medium">Solo anual</span>
      </label>
    </div>
  );
}

export function PlanFormModal({ initial, onClose, onSaved }: PlanFormModalProps) {
  const isEdit = Boolean(initial);
  const [values, setValues] = useState<PlanFormValues>(() => createInitialPlanValues(initial));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-border-subtle bg-surface-panel p-5 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-ink-primary">
            {isEdit && initial ? `Editar plan: ${initial.displayName}` : 'Crear nuevo plan'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="text-ink-muted hover:text-ink-primary cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 text-xs">
          {!isEdit && (
            <label className="block space-y-1">
              <span className="font-semibold text-ink-secondary">Slug identificador</span>
              <input required value={values.name} onChange={(e) => setField('name', e.target.value)} placeholder="ej. broker-vip" className={INPUT_CLS} />
            </label>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="font-semibold text-ink-secondary">Nombre visible</span>
              <input required value={values.displayName} onChange={(e) => setField('displayName', e.target.value)} placeholder="Broker VIP" className={INPUT_CLS} />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink-secondary">Clasificaciones / mes</span>
              <input type="number" min={0} required value={values.classificationLimit} onChange={(e) => setField('classificationLimit', e.target.value)} className={`${INPUT_CLS} font-mono`} />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="font-semibold text-ink-secondary">Mensual ($)</span>
              <input type="number" min={0} step="0.01" value={values.basePrice} onChange={(e) => setField('basePrice', e.target.value)} className={`${INPUT_CLS} font-mono`} />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink-secondary">Anual ($)</span>
              <input type="number" min={0} step="0.01" value={values.annualPriceUsd} onChange={(e) => setField('annualPriceUsd', e.target.value)} className={`${INPUT_CLS} font-mono`} />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-ink-secondary">Máx. usuarios</span>
              <input type="number" min={1} value={values.maxUsers} onChange={(e) => setField('maxUsers', e.target.value)} className={`${INPUT_CLS} font-mono`} />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="font-semibold text-ink-secondary">Descripción</span>
            <input value={values.description} onChange={(e) => setField('description', e.target.value)} className={INPUT_CLS} />
          </label>
          <PlanFormCheckboxes values={values} onChange={setField} />
          {values.allowOverage && (
            <label className="block space-y-1">
              <span className="font-semibold text-ink-secondary">Tarifa overage ($)</span>
              <input type="number" min={0} step="0.01" value={values.overagePrice} onChange={(e) => setField('overagePrice', e.target.value)} className={`${INPUT_CLS} font-mono`} />
            </label>
          )}
          <label className="block space-y-1">
            <span className="font-semibold text-ink-secondary">Beneficios (uno por línea)</span>
            <textarea rows={3} value={values.featuresText} onChange={(e) => setField('featuresText', e.target.value)} className={INPUT_CLS} />
          </label>
          {error && <p className="text-rose-600 dark:text-rose-400 font-medium">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-3 py-2 rounded-lg border border-border-strong text-ink-secondary hover:bg-surface-hover cursor-pointer">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-accent-brand text-white font-semibold hover:bg-accent-brand-hover disabled:opacity-50 cursor-pointer">
              {saving ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Crear plan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
