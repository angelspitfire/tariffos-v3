import { describe, expect, it } from 'vitest';
import type { A2UIDossierComponent, A2UIEnvelope } from '@tariffos/shared-types';
import {
  accumulateEveToolResult,
  createEnvelopeAccumulator,
  finalizeEveEnvelope,
} from '../eve-envelope-assembly';

function makeItemEnvelope(opts: {
  id: string;
  hsCode: string;
  description: string;
  confidencePct: number;
  status?: 'classified' | 'needs_details';
  adValoremPercent?: number;
  vatPercent?: number;
  legalRegime?: string;
}): A2UIEnvelope {
  const dossier: A2UIDossierComponent = {
    type: 'dossier',
    id: `dos-${opts.id}`,
    title: `Dictamen ${opts.description}`,
    hsCode: opts.hsCode,
    commercialDescription: opts.description,
    officialDescription: `Oficial: ${opts.description}`,
    jurisdictionName: 'Venezuela (SENIAT)',
    confidenceLevel: opts.confidencePct >= 85 ? 'Alto' : 'Medio',
    confidencePct: opts.confidencePct,
    confidenceReason: `Razón para ${opts.hsCode}`,
    rgiSteps: [{ rule: 'RGI 1', application: `Partida ${opts.hsCode.slice(0, 4)}` }],
    legalNotes: ['Nota 1 Sección XVI'],
    technicalSpecs: [{ key: 'Tipo', value: opts.description }],
    permits: [{ code: 'REG-01', name: 'Permiso Sanitario', organism: 'SACS' }],
    unresolved: opts.status === 'needs_details' ? ['¿Cuál es la potencia nominal?'] : undefined,
  };

  return {
    assistantMessage: `Clasificado ${opts.description}`,
    classificationStatus: opts.status ?? 'classified',
    workflowState: opts.status === 'needs_details' ? 'needs_input' : 'classified',
    inlineComponents: [
      {
        type: 'verdict',
        id: `ver-${opts.id}`,
        hsCode: opts.hsCode,
        description: opts.description,
        adValoremPercent: opts.adValoremPercent ?? 10,
        vatPercent: opts.vatPercent ?? 16,
        customsFeePercent: 1,
        legalRegimeCode: opts.legalRegime ?? 'Libre',
        legalRegimeSummary: opts.legalRegime ?? 'Libre',
        confidenceLabel: opts.confidencePct >= 85 ? 'Alto' : 'Medio',
        rgiApplied: ['RGI 1'],
        preferredCanvasTab: 'dossier',
      },
    ],
    canvasComponents: [dossier],
  };
}

describe('eve-envelope-assembly multi-item promotion', () => {
  it('keeps a single classify_item envelope as dossier', () => {
    const acc = createEnvelopeAccumulator();
    accumulateEveToolResult(acc, {
      kind: 'envelope',
      envelope: makeItemEnvelope({ id: '1', hsCode: '8504.40.90.00', description: 'Inversor solar', confidencePct: 92 }),
    });
    const result = finalizeEveEnvelope(acc);
    expect(result?.canvasComponents.map((c) => c.type)).toEqual(['dossier']);
  });

  it('promotes multiple distinct classify_item envelopes in one turn into a batch_manifest', () => {
    const acc = createEnvelopeAccumulator();
    accumulateEveToolResult(acc, {
      kind: 'envelope',
      envelope: makeItemEnvelope({
        id: '1',
        hsCode: '8504.40.90.00',
        description: 'Inversor solar 5kW',
        confidencePct: 94,
        adValoremPercent: 10,
      }),
    });
    accumulateEveToolResult(acc, {
      kind: 'envelope',
      envelope: makeItemEnvelope({
        id: '2',
        hsCode: '8541.43.00.00',
        description: 'Panel solar 550W',
        confidencePct: 72,
        status: 'needs_details',
        adValoremPercent: 0,
        legalRegime: 'R6',
      }),
    });

    const result = finalizeEveEnvelope(acc);
    expect(result).not.toBeNull();
    const batch = result?.canvasComponents.find((c) => c.type === 'batch_manifest');
    expect(batch).toBeDefined();
    if (batch?.type !== 'batch_manifest') return;

    expect(batch.items).toHaveLength(2);
    expect(batch.items[0]?.hsCode).toBe('8504.40.90.00');
    expect(batch.items[0]?.status).toBe('classified');
    expect(batch.items[0]?.confidencePct).toBe(94);
    expect(batch.items[1]?.hsCode).toBe('8541.43.00.00');
    expect(batch.items[1]?.status).toBe('needs_review');
    expect(batch.items[1]?.unresolved).toEqual(['¿Cuál es la potencia nominal?']);
    expect(batch.items[1]?.permits).toEqual([{ code: 'REG-01', name: 'Permiso Sanitario', organism: 'SACS' }]);

    const docSummary = result?.inlineComponents.find((c) => c.type === 'document_summary');
    expect(docSummary).toBeDefined();
  });
});
