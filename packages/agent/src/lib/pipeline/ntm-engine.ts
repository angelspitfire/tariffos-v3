import type { A2UIPermitItem, NtmApplicability } from '@tariffos/shared-types';
import { parseStructuredPermit } from './permit-parser.js';

const PROHIBITED_PERMIT_CODES = new Set(['RL-1', 'RL-2']);
const OGA_RADAR_MIN_CONFIDENCE = 0.8;

const CONDITIONAL_NTM_PATTERN =
  /\b(solo|solamente|unicamente|cuando|excepto|salvo|si\s+se\s+destin(?:a|an|e|en)?|uso\s+humano|uso\s+industrial|uso\s+veterinario|excede|inferior\s+a|superior\s+a|siempre\s+que|con\s+excepcion)\b/i;

const OGA_DOMAIN_LABELS: Record<string, { organism: string; action: string }> = {
  telecom_conatel: {
    organism: 'CONATEL (Homologación Telecom)',
    action: 'Verificar si el equipo emite radiofrecuencia y requiere homologación CONATEL previo al embarque.',
  },
  health_mpps: {
    organism: 'MPPS / SACS (Permiso Sanitario)',
    action: 'Verificar si requiere Registro Sanitario o Permiso Sanitario MPPS/SACS previo al embarque.',
  },
  agro_insai: {
    organism: 'INSAI (Permiso Fito/Zoosanitario)',
    action: 'Verificar requisito fito/zoosanitario ante INSAI previo al embarque.',
  },
  chemical_controlled: {
    organism: 'SUNAQUIM / Químico Controlado',
    action: 'Verificar si la sustancia está sujeta a control RESQ / SUNAQUIM previo al embarque.',
  },
};

export interface NtmPermitAssessment {
  code: string;
  applicability: NtmApplicability;
  rationale: string;
  preShipmentAction: string;
}

export interface NtmDisambiguationInput {
  hsCode: string;
  productDescription: string;
  originCountry: string;
  countryCode: string;
  legalRegimeNote?: string;
  permits: A2UIPermitItem[];
  ogaDomain?: string;
}

export type NtmDisambiguator = (input: NtmDisambiguationInput) => Promise<NtmPermitAssessment[]>;

export interface EvaluateNtmInput {
  hsCode: string;
  productDescription: string;
  originCountry: string;
  countryCode: string;
  rawPermits: string[];
  legalRegimeNote?: string | null;
  prohibited?: boolean;
  ogaHint?: { domain?: string; confidence?: number };
  disambiguate?: NtmDisambiguator;
}

/** Detects conditional triggers or exceptions in legal regime notes requiring LLM disambiguation. */
export function hasConditionalNtmLanguage(note?: string | null): boolean {
  if (!note) return false;
  const normalized = note.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return CONDITIONAL_NTM_PATTERN.test(normalized);
}

function buildDefaultAction(permit: A2UIPermitItem, applicability: NtmApplicability): string {
  if (applicability === 'prohibited') {
    return 'Mercancía prohibida o reservada: no embarcar sin autorización legal expresa.';
  }
  if (applicability === 'verify_with_broker') {
    return `Validar aplicabilidad de ${permit.code} (${permit.organism}) con el agente aduanal antes de embarcar.`;
  }
  return `Tramitar ${permit.name} ante ${permit.organism} previo al embarque.`;
}

function mergeAssessment(permit: A2UIPermitItem, assessment?: NtmPermitAssessment): A2UIPermitItem {
  if (!assessment) {
    return {
      ...permit,
      mandatory: true,
      applicability: 'verify_with_broker',
      preShipmentAction: buildDefaultAction(permit, 'verify_with_broker'),
    };
  }
  return {
    ...permit,
    mandatory: assessment.applicability !== 'conditional_exempt',
    applicability: assessment.applicability,
    rationale: assessment.rationale,
    preShipmentAction: assessment.preShipmentAction,
  };
}

/**
 * Hybrid SQL + bounded LLM Non-Tariff Measure (NTM) engine.
 * Runs 100% deterministically on SQL permits unless conditional notes or OGA-vs-SQL gaps appear.
 */
export async function evaluateNtmRequirements(input: EvaluateNtmInput): Promise<A2UIPermitItem[]> {
  const parsed = input.rawPermits.map((raw) => parseStructuredPermit(raw, raw));
  const ogaDomain = input.ogaHint?.domain;
  const hasOgaGap =
    parsed.length === 0 &&
    Boolean(ogaDomain && ogaDomain !== 'none' && (input.ogaHint?.confidence ?? 0) >= OGA_RADAR_MIN_CONFIDENCE);

  if (parsed.length === 0 && !hasOgaGap) return [];

  if (hasOgaGap && ogaDomain) {
    const meta = OGA_DOMAIN_LABELS[ogaDomain] ?? {
      organism: ogaDomain,
      action: 'Validar posibles permisos OGA previo al embarque.',
    };
    const fallbackItem: A2UIPermitItem = {
      code: 'OGA-CHECK',
      name: 'Verificación preventiva por dominio regulado',
      organism: meta.organism,
      mandatory: true,
      applicability: 'verify_with_broker',
      rationale: 'System One detectó dominio regulado aunque la subpartida no registra código RL directo.',
      preShipmentAction: meta.action,
    };
    if (!input.disambiguate) return [fallbackItem];
    try {
      const assessed = await input.disambiguate({
        hsCode: input.hsCode,
        productDescription: input.productDescription,
        originCountry: input.originCountry,
        countryCode: input.countryCode,
        legalRegimeNote: input.legalRegimeNote ?? undefined,
        permits: [fallbackItem],
        ogaDomain,
      });
      const ogaCheck = assessed.find((a) => a.code === 'OGA-CHECK');
      return ogaCheck ? [mergeAssessment(fallbackItem, ogaCheck)] : [fallbackItem];
    } catch {
      return [fallbackItem];
    }
  }

  const conditional =
    hasConditionalNtmLanguage(input.legalRegimeNote) || input.rawPermits.some(hasConditionalNtmLanguage);
  const nonProhibited = parsed.filter((p) => !input.prohibited && !PROHIBITED_PERMIT_CODES.has(p.code));

  if (!conditional || nonProhibited.length === 0) {
    return parsed.map((permit) => {
      const isProhibited = Boolean(input.prohibited || PROHIBITED_PERMIT_CODES.has(permit.code));
      const applicability: NtmApplicability = isProhibited ? 'prohibited' : 'mandatory';
      return {
        ...permit,
        mandatory: true,
        applicability,
        preShipmentAction: buildDefaultAction(permit, applicability),
      };
    });
  }

  let assessmentMap = new Map<string, NtmPermitAssessment>();
  if (input.disambiguate) {
    try {
      const assessed = await input.disambiguate({
        hsCode: input.hsCode,
        productDescription: input.productDescription,
        originCountry: input.originCountry,
        countryCode: input.countryCode,
        legalRegimeNote: input.legalRegimeNote ?? undefined,
        permits: nonProhibited,
      });
      assessmentMap = new Map(assessed.map((a) => [a.code, a]));
    } catch {
      assessmentMap = new Map();
    }
  }

  return parsed.map((permit) => {
    if (input.prohibited || PROHIBITED_PERMIT_CODES.has(permit.code)) {
      return {
        ...permit,
        mandatory: true,
        applicability: 'prohibited' as const,
        preShipmentAction: buildDefaultAction(permit, 'prohibited'),
      };
    }
    return mergeAssessment(permit, assessmentMap.get(permit.code));
  });
}
