import { describe, expect, it } from 'vitest';
import type { A2UIBatchItem, A2UIBatchManifestComponent } from '@tariffos/shared-types';
import { getJurisdictionById } from '../jurisdictions';
import { batchItemToDossier } from '../batch-item-dossier';

const manifest: A2UIBatchManifestComponent = {
  type: 'batch_manifest',
  id: 'batch-1',
  title: 'Manifiesto Solar',
  documentReference: 'INV-2026-0918',
  currencyCode: 'USD',
  items: [],
};

describe('batchItemToDossier', () => {
  it('projects a classified batch item into a full A2UIDossierComponent', () => {
    const item: A2UIBatchItem = {
      lineNumber: 1,
      skuOrRef: 'SG-INV5K',
      description: 'Inversor solar híbrido 5 kW',
      officialDescription: 'Convertidores estáticos: Los demás',
      sourceDoc: 'INV-2026-0918',
      quantityText: '12 PCS',
      fobValue: 5040,
      currencyCode: 'USD',
      hsCode: '8504.40.90.00',
      adValoremPercent: 10,
      vatPercent: 16,
      legalRegime: 'Libre',
      status: 'classified',
      confidenceLevel: 'Alto',
      confidencePct: 94,
      confidenceReason: 'Subpartida 8504.40 por convertidor estático.',
      rgiPath: [{ rule: 'RGI 1', application: 'Partida 85.04' }],
      legalNotes: ['Nota 2 Sección XVI'],
      technicalSpecs: [{ key: 'Potencia', value: '5 kW' }],
      permits: [{ code: 'REG-01', name: 'Certificado eléctrico', organism: 'SENCAMER' }],
    };

    const dossier = batchItemToDossier(item, manifest, getJurisdictionById('ve-seniat'));
    expect(dossier.type).toBe('dossier');
    expect(dossier.id).toBe('batch-1-line-1');
    expect(dossier.hsCode).toBe('8504.40.90.00');
    expect(dossier.commercialDescription).toBe('Inversor solar híbrido 5 kW');
    expect(dossier.officialDescription).toBe('Convertidores estáticos: Los demás');
    expect(dossier.jurisdictionName).toBe('Venezuela (SENIAT)');
    expect(dossier.rgiSteps).toHaveLength(1);
    expect(dossier.legalNotes).toEqual(['Nota 2 Sección XVI']);
    expect(dossier.permits).toHaveLength(1);
    expect(dossier.reviewStatus).toBe('draft_ai');
  });

  it('marks needs_review item with in_review status and agentReviewTrigger from missing questions', () => {
    const item: A2UIBatchItem = {
      lineNumber: 2,
      description: 'Panel solar 550W',
      sourceDoc: 'INV-2026-0918',
      quantityText: '80 PCS',
      fobValue: 9600,
      currencyCode: 'USD',
      hsCode: '8541.43.00.00',
      adValoremPercent: 0,
      vatPercent: 16,
      legalRegime: 'Libre',
      status: 'needs_review',
      confidenceLevel: 'Medio',
      confidencePct: 72,
      confidenceReason: 'Falta confirmar si incluye microinversor.',
      clarifyingQuestions: [
        {
          id: 'q-1',
          question: '¿Tiene microinversor integrado?',
          fieldKey: 'especificaciones_tecnicas',
          inputType: 'select',
          options: ['Sí', 'No'],
          critical: true,
        },
      ],
    };

    const dossier = batchItemToDossier(item, manifest, getJurisdictionById('ve-seniat'));
    expect(dossier.reviewStatus).toBe('in_review');
    expect(dossier.unresolved).toEqual(['¿Tiene microinversor integrado?']);
    expect(dossier.agentReviewTrigger?.reason).toContain('microinversor');
    expect(dossier.agentReviewTrigger?.missingFields).toEqual(['¿Tiene microinversor integrado?']);
  });
});
