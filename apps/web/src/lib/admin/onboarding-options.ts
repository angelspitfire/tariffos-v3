import type { AdminPlanRecord } from '@tariffos/shared-types';

export const ONBOARDING_COUNTRY_OPTIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'VE', label: 'VE — Venezuela' },
  { code: 'CO', label: 'CO — Colombia' },
  { code: 'PA', label: 'PA — Panamá' },
  { code: 'US', label: 'US — Estados Unidos' },
  { code: 'MX', label: 'MX — México' },
  { code: 'EC', label: 'EC — Ecuador' },
  { code: 'PE', label: 'PE — Perú' },
  { code: 'CL', label: 'CL — Chile' },
  { code: 'DO', label: 'DO — Rep. Dominicana' },
  { code: 'ES', label: 'ES — España' },
];

export async function parseActiveAdminPlans(res: Response): Promise<AdminPlanRecord[] | null> {
  const json = (await res.json()) as { plans?: AdminPlanRecord[] } | null;
  if (!json?.plans || json.plans.length === 0) return null;
  return json.plans.filter((p) => !p.isArchived);
}
