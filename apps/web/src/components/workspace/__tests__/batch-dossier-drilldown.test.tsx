import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { A2UIBatchManifestComponent, UserProfileSettings } from '@tariffos/shared-types';
import { getJurisdictionById } from '@/lib/workspace/jurisdictions';
import { DEFAULT_USER_PROFILE } from '@/lib/workspace/types';
import { CanvasArtifactRenderer } from '../organisms/CanvasArtifactRenderer';

const profile = DEFAULT_USER_PROFILE as UserProfileSettings;

const batchManifest: A2UIBatchManifestComponent = {
  type: 'batch_manifest',
  id: 'batch-drill-1',
  title: 'Factura Multi-Ítem #900',
  currencyCode: 'USD',
  items: [
    {
      lineNumber: 1,
      skuOrRef: 'INV-5K',
      description: 'Inversor solar híbrido 5 kW',
      officialDescription: 'Convertidores estáticos: Los demás',
      sourceDoc: 'factura.pdf',
      quantityText: '4 u',
      fobValue: 2000,
      currencyCode: 'USD',
      hsCode: '8504.40.90.00',
      adValoremPercent: 10,
      vatPercent: 16,
      legalRegime: 'Libre',
      status: 'classified',
      confidenceLevel: 'Alto',
      confidencePct: 95,
      rgiPath: [{ rule: 'RGI 1', application: 'Partida 85.04' }],
      legalNotes: ['Nota 2 Sección XVI'],
    },
    {
      lineNumber: 2,
      skuOrRef: 'PV-550',
      description: 'Panel solar fotovoltaico 550W',
      officialDescription: 'Células fotovoltaicas ensambladas en módulos',
      sourceDoc: 'factura.pdf',
      quantityText: '20 u',
      fobValue: 4800,
      currencyCode: 'USD',
      hsCode: '8541.43.00.00',
      adValoremPercent: 0,
      vatPercent: 16,
      legalRegime: 'R6',
      status: 'needs_review',
      confidenceLevel: 'Medio',
      confidencePct: 72,
      confidenceReason: 'Confirmar si incorpora microinversor.',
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
      flags: [{ type: 'warn', title: 'Permiso requerido', text: 'Requiere R6' }],
    },
  ],
};

describe('Batch summary indicators and drill-down to single-item DossierView', () => {
  it('shows missing-data and alert indicators in batch summary and opens single-item DossierView on item click', async () => {
    const user = userEvent.setup();

    render(
      <CanvasArtifactRenderer
        renderKey="batch-drill-1"
        activeTab="batch_manifest"
        components={[batchManifest]}
        activeArtifactId="batch-drill-1"
        jurisdiction={getJurisdictionById('ve-seniat')}
        profile={profile}
        workflowMode="agent_decides"
        onApproveDossier={vi.fn()}
        onRequestDossierReview={vi.fn()}
        onSaveSku={vi.fn()}
        onSaveSignature={vi.fn()}
        onExportPdf={vi.fn()}
        onConfirmBatchItem={vi.fn()}
        onOpenRgi={vi.fn()}
      />,
    );

    // Summary indicators for missing data & alerts on item 2
    expect(await screen.findByText(/Faltan 1 dato/i, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/^Alerta$/i)).toBeInTheDocument();

    // Click on item 2 row -> opens single-item DossierView
    const row2 = screen.getByText('Panel solar fotovoltaico 550W').closest('tr');
    expect(row2).not.toBeNull();
    await user.click(row2!);

    expect(await screen.findByRole('button', { name: /Volver al Lote/i }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/Ítem 2 de 2/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copiar código 8541\.43\.00\.00/i })).toBeInTheDocument();
    expect(screen.getByText('Células fotovoltaicas ensambladas en módulos')).toBeInTheDocument();

    // Return to batch summary
    await user.click(screen.getByRole('button', { name: /Volver al Lote/i }));
    expect(screen.getByText('Factura Multi-Ítem #900')).toBeInTheDocument();
  });
});
