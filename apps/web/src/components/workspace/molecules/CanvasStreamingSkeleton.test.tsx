// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PendingCanvasArtifact } from '@/lib/workspace/canvas-streaming';
import { CanvasStreamingSkeleton } from './CanvasStreamingSkeleton';

function renderPending(pending: PendingCanvasArtifact) {
  return render(<CanvasStreamingSkeleton pending={pending} />);
}

describe('CanvasStreamingSkeleton', () => {
  it('renders dossier skeleton with live phase, subject, busy state, and RGI pipeline stages', () => {
    renderPending({
      key: 'pending:cls-1',
      kind: 'dossier',
      kindLabel: 'Dictamen',
      phaseLabel: 'Aplicando RGI 1→6…',
      subject: 'Inversor solar híbrido 5 kW',
    });

    const container = screen.getByRole('status');
    expect(container.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByText('Generando en vivo')).toBeTruthy();
    expect(screen.getByText('Aplicando RGI 1→6…')).toBeTruthy();
    expect(screen.getByText('Inversor solar híbrido 5 kW')).toBeTruthy();
    expect(screen.getByText('Arancel VE')).toBeTruthy();
    expect(screen.getByText('RGI 1→6')).toBeTruthy();
  });

  it('renders calculator CIF KPI blueprint', () => {
    renderPending({
      key: 'pending:calc-1',
      kind: 'calculator',
      kindLabel: 'Tributos CIF',
      phaseLabel: 'Calculando tributos y valor CIF…',
      subject: '8504.40.90.00',
    });

    expect(screen.getByText('Valor CIF')).toBeTruthy();
    expect(screen.getByText('Total tributos')).toBeTruthy();
    expect(screen.getByText('Tasa BCV')).toBeTruthy();
  });

  it('renders batch manifest skeleton with determinate progress bar when progressPct is provided', () => {
    renderPending({
      key: 'pending:batch-1',
      kind: 'batch_manifest',
      kindLabel: 'Lote',
      phaseLabel: 'Clasificando 4/10 ítems…',
      subject: 'factura.csv',
      progressPct: 40,
    });

    const progress = screen.getByRole('progressbar');
    expect(progress.getAttribute('aria-valuenow')).toBe('40');
    expect(screen.getByText('40%')).toBeTruthy();
  });
});
