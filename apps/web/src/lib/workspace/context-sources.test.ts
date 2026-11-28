import { describe, expect, it } from 'vitest';
import type { A2UIEnvelope } from '@tariffos/shared-types';
import { extractContextSources } from './context-sources';

const BASE_ENVELOPE: A2UIEnvelope = {
  assistantMessage: 'Clasificado en 8504.40.90.00.',
  classificationStatus: 'classified',
  inlineComponents: [
    {
      type: 'verdict',
      id: 'v-1',
      hsCode: '8504.40.90.00',
      description: 'Inversor solar híbrido 5 kW',
      adValoremPercent: 10,
      vatPercent: 16,
      customsFeePercent: 1,
      legalRegimeCode: 'Libre',
      legalRegimeSummary: 'Sin restricciones',
      confidenceLabel: 'Alto',
      rgiApplied: ['RGI 1', 'RGI 6'],
      preferredCanvasTab: 'dossier',
    },
  ],
  canvasComponents: [
    {
      type: 'dossier',
      id: 'd-1',
      title: 'Dictamen Técnico',
      hsCode: '8504.40.90.00',
      officialDescription: 'Los demás convertidores estáticos',
      jurisdictionName: 'Venezuela',
      rgiSteps: [],
      legalNotes: ['Nota 2 Sección XVI'],
      technicalSpecs: [],
      permits: [],
    },
    {
      type: 'calculator',
      id: 'c-1',
      title: 'Liquidación CIF',
      hsCode: '8504.40.90.00',
      adValoremPercent: 10,
      vatPercent: 16,
      customsServiceFeePercent: 1,
      currencyCode: 'USD',
      localCurrencyCode: 'VES',
      suggestedExchangeRate: 926.35,
      exemptionAvailable: false,
    },
  ],
};

describe('extractContextSources (Fase 3)', () => {
  it('extracts deduplicated sources from completed tools and envelope with VE 2026 label', () => {
    const sources = extractContextSources({
      jurisdictionId: 've-seniat',
      toolItems: [
        { toolCallId: 't-1', toolName: 'search_tariff', completed: true },
        { toolCallId: 't-2', toolName: 'classify_item', completed: true },
        { toolCallId: 't-3', toolName: 'web_search', completed: true },
        { toolCallId: 't-4', toolName: 'get_bcv_rate', completed: true },
        { toolCallId: 't-5', toolName: 'calculate_duties', completed: false },
      ],
      envelope: BASE_ENVELOPE,
    });

    expect(sources.map((s) => s.label)).toEqual([
      'Arancel VE 2026',
      'Ficha web',
      'Tasa BCV',
      'Notas legales (1)',
    ]);
  });

  it('uses generic tariff label outside VE, exposes OGA permits, RGI fallback, and attachments capped at 5', () => {
    const sources = extractContextSources({
      jurisdictionId: 'co-dian',
      attachmentNames: ['factura.pdf', 'packing-list.xlsx'],
      envelope: {
        ...BASE_ENVELOPE,
        canvasComponents: [
          {
            type: 'dossier',
            id: 'd-2',
            title: 'Dictamen',
            hsCode: '2106.90.29.00',
            officialDescription: 'Preparaciones',
            jurisdictionName: 'Colombia',
            rgiSteps: [],
            legalNotes: [],
            technicalSpecs: [],
            permits: [{ code: 'RL-12', name: 'Sanidad', organism: 'INVIMA' }],
          },
        ],
      },
    });

    expect(sources.map((s) => s.label)).toEqual([
      'Arancel oficial',
      'Permisos OGA (1)',
      'RGI 1 · RGI 6',
      '2 adjuntos',
    ]);
  });

  it('ignores incomplete or errored tool calls when building settled context pills', () => {
    const sources = extractContextSources({
      jurisdictionId: 've-seniat',
      toolItems: [
        { toolCallId: 't-err', toolName: 'web_search', completed: true, isError: true },
        { toolCallId: 't-run', toolName: 'get_bcv_rate', completed: false },
      ],
    });
    expect(sources).toEqual([]);
  });
});
