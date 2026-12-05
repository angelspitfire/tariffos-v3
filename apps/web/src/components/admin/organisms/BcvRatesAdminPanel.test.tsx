import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  adminFetchJson: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
}));

vi.mock('@/lib/admin/admin-fetch', () => ({
  adminFetchJson: mocks.adminFetchJson,
}));

import { BcvRatesAdminPanel } from './BcvRatesAdminPanel';

describe('BcvRatesAdminPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders USD/VES and EUR/VES cards when API returns rates as a Record map', async () => {
    mocks.adminFetchJson.mockResolvedValue({
      rates: {
        'USD/VES': {
          pair: 'USD/VES',
          rate: 52.45,
          valueDate: '2026-12-04',
          source: 'bcv.org.ve',
        },
        'EUR/VES': {
          pair: 'EUR/VES',
          rate: 55.1234,
          valueDate: '2026-12-04',
          source: 'bcv.org.ve',
        },
      },
      history: [
        {
          id: 'rate-1',
          pair: 'USD/VES',
          rate: 52.45,
          valueDate: '2026-12-04',
          source: 'bcv.org.ve',
        },
      ],
    });

    render(<BcvRatesAdminPanel />);

    const usdLabel = await screen.findByText('USD/VES');
    const usdCard = usdLabel.parentElement;
    expect(usdCard).not.toBeNull();
    expect(within(usdCard as HTMLElement).getByText('Bs. 52.4500')).toBeInTheDocument();
    expect(screen.getAllByText('Bs. 52.4500')).toHaveLength(2);
    expect(screen.getByText('Bs. 55.1234')).toBeInTheDocument();
    expect(screen.getByText('Últimos registros')).toBeInTheDocument();
  });

  it('also supports rates returned as an array without throwing', async () => {
    mocks.adminFetchJson.mockResolvedValue({
      rates: [
        {
          pair: 'USD/VES',
          rate: 50.1,
          valueDate: '2026-12-01',
          source: 'manual_admin',
        },
      ],
      history: [],
    });

    render(<BcvRatesAdminPanel />);

    expect(await screen.findByText('Bs. 50.1000')).toBeInTheDocument();
    expect(screen.getByText('Sin registro')).toBeInTheDocument();
  });
});
