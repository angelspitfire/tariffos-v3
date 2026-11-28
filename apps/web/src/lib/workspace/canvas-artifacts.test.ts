import { describe, expect, it } from 'vitest';
import type { A2UIBatchManifestComponent, A2UICalculatorComponent, A2UIDossierComponent } from '@tariffos/shared-types';
import { extractCanvasArtifacts, mapCanvasTabToArtifactKind, resolveDefaultOpenKeys } from './canvas-artifacts';
import type { WorkspaceMessage } from './types';

function makeDossier(hsCode: string, approved = false): A2UIDossierComponent {
  return {
    type: 'dossier', id: `dos-${hsCode}`, title: 'Dictamen Técnico', hsCode,
    officialDescription: `Producto ${hsCode}`, jurisdictionName: 'Venezuela (SENIAT)',
    rgiSteps: [{ rule: 'RGI 1', application: 'Partida aplicable' }], legalNotes: [], technicalSpecs: [], permits: [],
    reviewStatus: approved ? 'approved' : 'draft_ai',
  };
}

function makeCalc(hsCode: string): A2UICalculatorComponent {
  return {
    type: 'calculator', id: `calc-${hsCode}`, title: 'Liquidación CIF', hsCode,
    adValoremPercent: 10, vatPercent: 16, customsServiceFeePercent: 1, currencyCode: 'USD',
    localCurrencyCode: 'VES', suggestedExchangeRate: 46.5, exemptionAvailable: false, originCountry: 'CN', incoterm: 'FOB',
  };
}

function makeBatch(): A2UIBatchManifestComponent {
  return {
    type: 'batch_manifest', id: 'batch-1', title: 'Manifiesto Solar', documentReference: 'INV-1',
    currencyCode: 'USD', items: [],
  };
}

describe('canvas-artifacts', () => {
  it('extracts emitted and derived artifacts across multiple messages and tracks sealed state', () => {
    const messages = [
      {
        id: 'm1', role: 'assistant', text: '', createdAt: '2026-11-28T10:00:00Z', jurisdictionId: 've-seniat',
        envelope: { inlineComponents: [], canvasComponents: [makeDossier('8504.40.90.00', true), makeCalc('8504.40.90.00')] },
      },
      {
        id: 'm2', role: 'assistant', text: '', createdAt: '2026-11-28T10:05:00Z', jurisdictionId: 've-seniat',
        envelope: { inlineComponents: [], canvasComponents: [makeBatch()] },
      },
    ] as unknown as WorkspaceMessage[];

    const artifacts = extractCanvasArtifacts(messages);
    const m1Dossier = artifacts.find((a) => a.key === 'm1:dossier');
    const m1Calc = artifacts.find((a) => a.key === 'm1:calculator');
    const m1Rgi = artifacts.find((a) => a.key === 'm1:rgi_comparator');
    const m2Batch = artifacts.find((a) => a.key === 'm2:batch_manifest');

    expect(m1Dossier).toMatchObject({ kindLabel: 'Dictamen', versionNumber: 1, isPrimary: true, emittedDirectly: true, sealed: true });
    expect(m1Calc).toMatchObject({ kindLabel: 'Tributos CIF', emittedDirectly: true, isPrimary: false });
    expect(m1Rgi).toMatchObject({ kindLabel: 'RGI y Comparador', emittedDirectly: false });
    expect(m2Batch).toMatchObject({ kindLabel: 'Lote', versionNumber: 2, isPrimary: true, emittedDirectly: true });
    expect(resolveDefaultOpenKeys(artifacts)).toEqual(['m2:batch_manifest']);
  });

  it('resolves all directly emitted tabs on the latest canvas message', () => {
    const messages = [
      {
        id: 'm1', role: 'assistant', text: '', createdAt: '2026-11-28T10:00:00Z', jurisdictionId: 've-seniat',
        envelope: { inlineComponents: [], canvasComponents: [makeDossier('8504.40.90.00'), makeCalc('8504.40.90.00')] },
      },
    ] as unknown as WorkspaceMessage[];

    const artifacts = extractCanvasArtifacts(messages);
    expect(resolveDefaultOpenKeys(artifacts)).toEqual(['m1:dossier', 'm1:calculator']);
    expect(mapCanvasTabToArtifactKind('comparison')).toBe('rgi_comparator');
    expect(mapCanvasTabToArtifactKind('calculator')).toBe('calculator');
  });
});
