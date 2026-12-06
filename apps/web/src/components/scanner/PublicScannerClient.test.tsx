import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { metadata as scannerPageMetadata } from '@/app/scanner/page';
import { consumePendingQuery, saveMockSession } from '@/lib/funnel/funnel-storage';
import type { ScannerRow } from '@/lib/scanner';
import { PublicScannerClient } from './organisms/PublicScannerClient';
import { ScannerResultsTable } from './organisms/ScannerResultsTable';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

describe('PublicScannerClient', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    pushMock.mockReset();
  });

  it('renders human Spanish finding labels without internal PLG jargon, recalculates on Incoterm change, and preloads CTA into onboarding', async () => {
    render(<PublicScannerClient />);

    expect(screen.getByText(/0 bytes subidos/i)).toBeInTheDocument();
    expect(screen.queryByText(/Ola 1 PLG/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cargar muestra Shopify/i }));

    await waitFor(() => {
      expect(screen.getByText(/VALVE-02/i)).toBeInTheDocument();
    });

    expect(screen.getAllByText('Sin partida HS').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Formato HS inválido').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Sin país de origen').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Sin costo / valor').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('MISSING_HS_CODE')).not.toBeInTheDocument();

    const initialHashText = screen.getByText(/sha256:/i).textContent;
    fireEvent.change(screen.getByLabelText('Incoterm base'), { target: { value: 'FOB' } });
    await waitFor(() => {
      expect(screen.getByText(/sha256:/i).textContent).not.toBe(initialHashText);
    });

    const cta = screen.getByRole('button', {
      name: /Autoclasificar estas 3 filas con Haforis RGI 1–6/i,
    });
    fireEvent.click(cta);

    const savedPrompt = consumePendingQuery();
    expect(savedPrompt).toContain('VALVE-02');
    expect(savedPrompt).toContain('SENS-03');
    expect(savedPrompt).toContain('SEAL-06');
    expect(pushMock).toHaveBeenCalledWith('/onboarding?plan=pilot&cycle=monthly&source=scanner');
  });

  it('routes directly to /app when user already has an active session', async () => {
    saveMockSession({
      userId: 'usr-1',
      email: 'agente@agencia.ve',
      fullName: 'Ana Aduana',
      provider: 'email',
    });
    render(<PublicScannerClient />);

    fireEvent.click(screen.getByRole('button', { name: /Cargar muestra Shopify/i }));
    await waitFor(() => expect(screen.getByText(/VALVE-02/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Autoclasificar estas 3 filas/i }));
    expect(pushMock).toHaveBeenCalledWith('/app');
  });

  it('displays explicit 100-row table and 50-row prompt truncation notices for large files', () => {
    const rows: ScannerRow[] = Array.from({ length: 110 }, (_, idx) => ({
      lineNumber: idx + 1,
      sku: `SKU-${idx + 1}`,
      description: `Producto ${idx + 1}`,
      hsCode: '',
      originCode: 'CO',
      quantity: 1,
      unitValue: 10,
      totalValue: 10,
      findings: ['MISSING_HS_CODE'],
    }));

    render(<ScannerResultsTable rows={rows} batch={null} onAutoclassify={vi.fn()} />);
    expect(
      screen.getByRole('button', { name: /Autoclasificar primeras 50 de 110 filas/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Mostrando las primeras 100 de 110 filas/i)).toBeInTheDocument();
  });

  it('marks /scanner page metadata as noindex/nofollow while unlisted from landing', () => {
    expect(scannerPageMetadata.robots).toEqual({ index: false, follow: false });
  });
});
