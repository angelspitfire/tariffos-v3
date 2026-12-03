import type { A2UIEnvelope } from '@tariffos/shared-types';
import { JURISDICTIONS } from './jurisdictions';
import type { WorkspaceThread } from './types';

export const READONLY_DEMO_THREAD_ID = 'demo-readonly-dossier';

const DEMO_PROMPT =
  'Inversor solar híbrido 5 kW 48V DC a 110/220V AC con controlador MPPT integrado de 100A';

const DEMO_ENVELOPE: A2UIEnvelope = {
  assistantMessage:
    'Clasificación completada para **Inversor solar híbrido 5 kW 48V DC a 110/220V AC**: subpartida nacional **8504.40.90.00** (Confianza Alta · 94%). Abre el Canvas para revisar la ruta RGI 1→6 y la liquidación CIF.',
  classificationStatus: 'classified',
  inlineComponents: [
    {
      type: 'verdict',
      id: 'demo-verdict-1',
      hsCode: '8504.40.90.00',
      description: 'Los demás convertidores estáticos (inversor solar híbrido 5 kW con MPPT)',
      confidenceLabel: 'Alto',
      adValoremPercent: 10,
      vatPercent: 16,
      customsFeePercent: 1,
      statisticalUnit: 'U',
      legalRegimeCode: 'Libre',
      legalRegimeSummary: 'Régimen general de importación sin licencia previa.',
      rgiApplied: ['RGI 1', 'RGI 6'],
      preferredCanvasTab: 'dossier',
    },
  ],
  canvasComponents: [
    {
      type: 'dossier',
      id: 'demo-dossier-1',
      title: 'Dictamen Técnico · Inversor solar 5 kW',
      hsCode: '8504.40.90.00',
      commercialDescription: DEMO_PROMPT,
      officialDescription: 'Los demás convertidores estáticos',
      jurisdictionName: 'Venezuela (SENIAT)',
      statisticalUnit: 'U',
      baseAdValoremPercent: 10,
      isBK: true,
      confidenceLevel: 'Alto',
      confidencePct: 94,
      confidenceReason: 'Función principal de conversión estática DC/AC con regulación MPPT integrada.',
      rgiSteps: [
        { rule: 'RGI 1', note: 'Nota 3 Sección XVI', application: 'Máquina electrónica de conversión de energía eléctrica.', conclusion: 'Partida 85.04' },
        { rule: 'RGI 6', application: 'No corresponde a fuentes para informática (8504.40.10); residual específica.', conclusion: '8504.40.90.00' },
      ],
      legalNotes: ['Sección XVI Nota 3 · Arancel Nacional Decreto 4.944'],
      technicalSpecs: [
        { key: 'Potencia nominal', value: '5 kW' },
        { key: 'Conversión', value: '48V DC → 110/220V AC' },
        { key: 'Regulación', value: 'Controlador solar MPPT 100A integrado' },
      ],
      permits: [],
      reviewStatus: 'draft_ai',
      verifiedAgainstOfficial: true,
    },
    {
      type: 'calculator',
      id: 'demo-calc-1',
      title: 'Liquidación CIF · 8504.40.90.00',
      hsCode: '8504.40.90.00',
      adValoremPercent: 10,
      vatPercent: 16,
      customsServiceFeePercent: 1,
      currencyCode: 'USD',
      localCurrencyCode: 'VES',
      suggestedExchangeRate: 46.5,
      exemptionAvailable: true,
      exemptionNote: 'Subpartida marcada como Bien de Capital (BK) sujeto a verificación de decreto vigente.',
    },
  ],
};

/**
 * Deterministic, zero-AI sample dossier shown inside `/app` when a newly registered
 * account is still locked in read-only mode awaiting payment verification.
 */
export function createReadOnlyDemoThread(): WorkspaceThread {
  const jurisdiction = JURISDICTIONS[0];
  const timestamp = '2026-11-26T12:00:00.000Z';

  return {
    id: READONLY_DEMO_THREAD_ID,
    title: 'Expediente Demostrativo · Inversor solar 5 kW',
    jurisdictionId: jurisdiction.id,
    status: 'regular',
    createdAt: timestamp,
    updatedAt: timestamp,
    messages: [
      { id: 'demo-msg-user', role: 'user', text: DEMO_PROMPT, createdAt: timestamp, jurisdictionId: jurisdiction.id },
      {
        id: 'demo-msg-assistant',
        role: 'assistant',
        text: DEMO_ENVELOPE.assistantMessage,
        createdAt: timestamp,
        jurisdictionId: jurisdiction.id,
        envelope: DEMO_ENVELOPE,
        latencyMs: 620,
      },
    ],
  };
}
