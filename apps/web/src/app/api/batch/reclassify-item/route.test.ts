import { afterEach, describe, expect, it, vi } from 'vitest';

describe('POST /api/batch/reclassify-item', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('re-classifies a single batch item with operator answers in offline mode and returns updated HS fields', async () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');

    const { POST } = await import('./route');
    const response = await POST(
      new Request('http://localhost:3000/api/batch/reclassify-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: 'Café arábica',
          countryCode: 'VE',
          answers: {
            estado: 'Tostado y molido sin descafeinar',
            origen: 'Colombia',
          },
        }),
      }),
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      hsCode: string;
      adValoremPercent: number;
      vatPercent: number;
      legalRegime: string;
      status: string;
    };
    expect(body.hsCode).toMatch(/^\d{4}\.\d{2}\.\d{2}\.\d{2}$/);
    expect(typeof body.adValoremPercent).toBe('number');
    expect(typeof body.vatPercent).toBe('number');
    expect(body.legalRegime.length).toBeGreaterThan(0);
    expect(['classified', 'needs_review']).toContain(body.status);
  });

  it('returns 400 when description is missing', async () => {
    const { POST } = await import('./route');
    const response = await POST(
      new Request('http://localhost:3000/api/batch/reclassify-item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: { q1: 'A' } }),
      }),
    );

    expect(response.status).toBe(400);
  });
});
