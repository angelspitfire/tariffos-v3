// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  A2UIBatchItem,
  A2UIComparisonComponent,
  A2UIDossierComponent,
  UserProfileSettings,
} from '@tariffos/shared-types';
import { DEFAULT_USER_PROFILE } from '@/lib/workspace/types';
import { JURISDICTIONS } from '@/lib/workspace/jurisdictions';
import { BatchItemInspector, type BatchItemConfirmation } from '../organisms/BatchItemInspector';
import { CanvasArtifactRenderer } from '../organisms/CanvasArtifactRenderer';

const ITEM: A2UIBatchItem = {
  lineNumber: 3,
  skuOrRef: 'SKU-3',
  description: 'Compresor de aire industrial 7.5 HP',
  sourceDoc: 'factura.xlsx',
  quantityText: '1 u',
  fobValue: 2200,
  currencyCode: 'USD',
  hsCode: '8414.80.19.00',
  adValoremPercent: 14,
  vatPercent: 16,
  legalRegime: 'Libre',
  status: 'needs_review',
  confidenceLevel: 'Medio',
  confidencePct: 72,
  confidenceReason: 'Validar ficha técnica',
};

const DOSSIER: A2UIDossierComponent = {
  type: 'dossier',
  id: 'dos-1',
  title: 'Dictamen',
  hsCode: '8504.40.90.00',
  officialDescription: 'Convertidor estático',
  jurisdictionName: 'Venezuela (SENIAT)',
  rgiSteps: [{ rule: 'RGI 1', application: 'Sección XVI', conclusion: 'Partida 8504' }],
  legalNotes: [],
  technicalSpecs: [],
  permits: [],
  reviewStatus: 'draft_ai',
};

const COMPARISON: A2UIComparisonComponent = {
  type: 'comparison',
  id: 'cmp-1',
  title: 'Comparador',
  candidates: [
    {
      hsCode: '8504.40.90.00',
      title: 'Demás convertidores estáticos',
      adValoremPercent: 10,
      vatPercent: 16,
      legalRegime: 'Libre',
      rgiRationale: 'RGI 1 y 6',
      pros: 'Ajuste general',
      cons: 'Residual',
      recommended: true,
    },
    {
      hsCode: '8504.40.10.00',
      title: 'Fuentes de alimentación estabilizadas',
      adValoremPercent: 14,
      vatPercent: 16,
      legalRegime: 'RL-20',
      rgiRationale: 'RGI 3a específica',
      pros: 'Partida específica',
      cons: 'Mayor arancel',
      recommended: false,
    },
  ],
};

describe('BatchItemInspector & CanvasArtifactRenderer callback wiring', () => {
  it('forwards updated 7-field MerceologicalSheetCard payload on BatchItemInspector confirm', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn<(update: BatchItemConfirmation) => void>();

    render(<BatchItemInspector item={ITEM} onConfirm={onConfirm} />);

    await user.click(screen.getByRole('button', { name: /Confirmar ficha/i }));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    const payload = onConfirm.mock.calls[0]?.[0];
    expect(payload?.merceologicalSheet).toBeDefined();
    expect(payload?.merceologicalSheet?.confirmedByUser).toBe(true);
  });

  it('forwards onAdoptCandidate from CanvasArtifactRenderer into RgiPathAndComparatorView', async () => {
    const user = userEvent.setup();
    const onAdoptCandidate = vi.fn();

    render(
      <CanvasArtifactRenderer
        renderKey="k-rgi"
        activeTab="rgi_comparator"
        components={[DOSSIER, COMPARISON]}
        activeArtifactId="msg-1"
        jurisdiction={JURISDICTIONS[0]!}
        profile={DEFAULT_USER_PROFILE as UserProfileSettings}
        workflowMode="agent_decides"
        onApproveDossier={vi.fn()}
        onRequestDossierReview={vi.fn()}
        onSaveSku={vi.fn()}
        onSaveSignature={vi.fn()}
        onExportPdf={vi.fn()}
        onConfirmBatchItem={vi.fn()}
        onOpenRgi={vi.fn()}
        onAdoptCandidate={onAdoptCandidate}
      />,
    );

    await user.click(await screen.findByRole('button', { name: /Adoptar 8504\.40\.10\.00/i }));
    expect(onAdoptCandidate).toHaveBeenCalledTimes(1);
    expect(onAdoptCandidate).toHaveBeenCalledWith(expect.objectContaining({ hsCode: '8504.40.10.00' }));
  });
});
