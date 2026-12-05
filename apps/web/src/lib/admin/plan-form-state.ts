import type { AdminPlanRecord } from '@tariffos/shared-types';

export interface PlanFormValues {
  name: string;
  displayName: string;
  description: string;
  basePrice: string;
  annualPriceUsd: string;
  classificationLimit: string;
  maxUsers: string;
  maxTrialSeats: string;
  overagePrice: string;
  allowOverage: boolean;
  isPublic: boolean;
  annualOnly: boolean;
  featuresText: string;
}

export function createInitialPlanValues(initial?: AdminPlanRecord | null): PlanFormValues {
  return {
    name: initial?.name ?? '',
    displayName: initial?.displayName ?? '',
    description: initial?.description ?? '',
    basePrice: String(initial?.basePrice ?? 99),
    annualPriceUsd: String(initial?.annualPriceUsd ?? 990),
    classificationLimit: String(initial?.classificationLimit ?? 150),
    maxUsers: String(initial?.maxUsers ?? 3),
    maxTrialSeats: initial?.maxTrialSeats ? String(initial.maxTrialSeats) : '',
    overagePrice: String(initial?.overagePrice ?? 0),
    allowOverage: initial?.allowOverage ?? false,
    isPublic: initial?.isPublic ?? true,
    annualOnly: initial?.annualOnly ?? false,
    featuresText: (initial?.features ?? []).join('\n'),
  };
}

export function buildPlanPayload(values: PlanFormValues, isEdit: boolean) {
  const trimmedSeats = values.maxTrialSeats.trim();
  const parsedSeats = trimmedSeats ? Number(trimmedSeats) : null;
  return {
    ...(isEdit ? {} : { name: values.name.trim().toLowerCase() }),
    displayName: values.displayName.trim(),
    description: values.description.trim() || undefined,
    basePrice: Number(values.basePrice),
    annualPriceUsd: Number(values.annualPriceUsd),
    annualOnly: values.annualOnly,
    classificationLimit: Number(values.classificationLimit),
    maxUsers: Number(values.maxUsers),
    maxTrialSeats: parsedSeats && parsedSeats > 0 ? Math.floor(parsedSeats) : null,
    overagePrice: Number(values.overagePrice),
    allowOverage: values.allowOverage,
    isPublic: values.isPublic,
    features: values.featuresText.split('\n').map((l) => l.trim()).filter(Boolean),
  };
}
