import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { consumePendingQuery } from '@/lib/funnel/funnel-storage';
import { PublicScannerClient } from './organisms/PublicScannerClient';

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

  it('renders privacy-first banner, audits sample Shopify CSV locally, and preloads CTA into onboarding', async () => {
    render(<PublicScannerClient />);

    expect(screen.getByText(/0 bytes subidos/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cargar muestra Shopify/i }));

    await waitFor(() => {
      expect(screen.getByText(/VALVE-02/i)).toBeInTheDocument();
    });

    expect(screen.getAllByText(/MISSING_HS_CODE/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/INVALID_HS_FORMAT/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/MISSING_ORIGIN/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/MISSING_COST_OR_VALUE/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/haforis-duty-v2\.0\.0/i)).toBeInTheDocument();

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
});
