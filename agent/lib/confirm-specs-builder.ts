import { z } from 'zod';
import {
  MerceologicalAttributeKeySchema,
  type MerceologicalAttributeKey,
} from '@tariffos/shared-types';

export const SpecConfirmItemSchema = z.object({
  key: MerceologicalAttributeKeySchema,
  label: z.string().trim().min(2),
  value: z.string().trim(),
  source: z.enum(['user_input', 'web_search', 'inferred', 'missing']).default('web_search'),
  critical: z.boolean().default(true),
  placeholder: z.string().optional(),
});

export type SpecConfirmItem = z.infer<typeof SpecConfirmItemSchema>;

const SPEC_CATEGORY_MAP: Record<
  MerceologicalAttributeKey,
  'morphological' | 'functional' | 'technical' | 'presentation'
> = {
  naturaleza_materia: 'morphological',
  composicion: 'morphological',
  estado_elaboracion: 'morphological',
  funcion_uso: 'functional',
  principio_funcionamiento: 'functional',
  especificaciones_tecnicas: 'technical',
  presentacion: 'presentation',
};

const BASE_SPEC_SCORE = 90;
const MISSING_SPEC_PENALTY = 15;
const HIGH_CONFIDENCE_THRESHOLD = 85;
const MEDIUM_CONFIDENCE_THRESHOLD = 60;

export function buildConfirmSpecsComponent(
  input: {
    message: string;
    title: string;
    contextHint?: string;
    productName?: string;
    brandModel?: string;
    webSearchUsed?: boolean;
    specs?: SpecConfirmItem[];
  },
  now: number,
) {
  const specs = input.specs ?? [];
  const attributes = specs.map((spec) => {
    const isEmpty = spec.value.trim().length === 0;
    return {
      key: spec.key,
      label: spec.label,
      category: SPEC_CATEGORY_MAP[spec.key],
      value: spec.value,
      provenance: isEmpty ? ('missing' as const) : spec.source,
      weight: spec.critical ? MISSING_SPEC_PENALTY : 5,
      critical: spec.critical,
      ...(spec.placeholder ? { placeholder: spec.placeholder } : {}),
    };
  });

  const missingCritical = attributes.filter((a) => a.critical && a.value.trim().length === 0);
  const penaltyPoints = missingCritical.length * MISSING_SPEC_PENALTY;
  const finalScore = Math.max(0, BASE_SPEC_SCORE - penaltyPoints);
  const level =
    finalScore >= HIGH_CONFIDENCE_THRESHOLD
      ? ('Alto' as const)
      : finalScore >= MEDIUM_CONFIDENCE_THRESHOLD
        ? ('Medio' as const)
        : ('Bajo' as const);

  return {
    type: 'merceological_sheet' as const,
    id: `ms-${now}`,
    mode: 'hitl_validation' as const,
    title: input.title,
    subtitle: input.contextHint ?? 'Revisa o edita cualquier campo antes de emitir el dictamen oficial.',
    sheet: {
      id: `sheet-${now}`,
      productName: input.productName ?? input.title,
      ...(input.brandModel ? { brandModel: input.brandModel } : {}),
      summary: input.message,
      attributes,
      missingCriticalKeys: missingCritical.map((a) => a.key),
      missingCriticalLabels: missingCritical.map((a) => a.label),
      webSearchTriggered: Boolean(input.webSearchUsed),
      webSearchReason: input.webSearchUsed
        ? 'Especificaciones obtenidas vía búsqueda web para validación del usuario.'
        : 'Resumen de supuestos declarados en conversación.',
      confidenceBreakdown: {
        baseScore: BASE_SPEC_SCORE,
        penaltyPoints,
        finalScore,
        level,
        penalties: missingCritical.map((a) => ({
          key: a.key,
          label: a.label,
          points: MISSING_SPEC_PENALTY,
          reason: `Falta confirmar ${a.label.toLowerCase()}.`,
        })),
      },
      confirmedByUser: false,
    },
  };
}
