import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const mockExchangeCodeForSession = vi.fn();
const mockVerifyOtp = vi.fn();
const mockResolvePostAuthCallbackRedirect = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      exchangeCodeForSession: mockExchangeCodeForSession,
      verifyOtp: mockVerifyOtp,
    },
  }),
}));

vi.mock('@/lib/funnel/server-account-gate', () => ({
  resolvePostAuthCallbackRedirect: (...args: unknown[]) =>
    mockResolvePostAuthCallbackRedirect(...args),
}));

describe('GET /auth/callback', () => {
  beforeEach(() => {
    mockExchangeCodeForSession.mockReset();
    mockVerifyOtp.mockReset();
    mockResolvePostAuthCallbackRedirect.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('exchanges PKCE code and redirects to public x-forwarded-host instead of internal localhost', async () => {
    mockExchangeCodeForSession.mockResolvedValue({ data: {}, error: null });

    const req = new Request(
      'http://localhost:3000/auth/callback?code=pkce-123&next=%2Fonboarding%3Fplan%3Dpilot',
      {
        headers: {
          'x-forwarded-host': 'tariffos.app',
          'x-forwarded-proto': 'https',
        },
      },
    );

    const res = await GET(req);
    expect(mockExchangeCodeForSession).toHaveBeenCalledWith('pkce-123');
    expect(res.headers.get('location')).toBe('https://tariffos.app/onboarding?plan=pilot');
  });

  it('verifies token_hash + type=signup for email confirmation templates and redirects to public origin', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://tariffos.app');
    mockVerifyOtp.mockResolvedValue({ data: {}, error: null });

    const req = new Request(
      'http://localhost:3000/auth/callback?token_hash=th_abc&type=signup&next=%2Fonboarding',
    );

    const res = await GET(req);
    expect(mockVerifyOtp).toHaveBeenCalledWith({
      token_hash: 'th_abc',
      type: 'signup',
    });
    expect(res.headers.get('location')).toBe('https://tariffos.app/onboarding');
  });

  it('passes exchanged Google OAuth userId and userEmail into resolvePostAuthCallbackRedirect so super_admin skips /onboarding', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://tariffos.app');
    mockExchangeCodeForSession.mockResolvedValue({
      data: {
        user: {
          id: 'd8620a44-5739-4ced-b1d0-3dd06313fb28',
          email: 'angel.alberto.fernandez@gmail.com',
        },
      },
      error: null,
    });
    mockResolvePostAuthCallbackRedirect.mockResolvedValue('/app');

    const req = new Request(
      'http://localhost:3000/auth/callback?code=google-pkce-code&next=%2Fonboarding%3Fplan%3Dpilot%26cycle%3Dmonthly',
    );

    const res = await GET(req);
    expect(mockResolvePostAuthCallbackRedirect).toHaveBeenCalledWith({
      userId: 'd8620a44-5739-4ced-b1d0-3dd06313fb28',
      userEmail: 'angel.alberto.fernandez@gmail.com',
      nextPath: '/onboarding?plan=pilot&cycle=monthly',
      isRecovery: false,
    });
    expect(res.headers.get('location')).toBe('https://tariffos.app/app');
  });

  it('marks recovery sessions on both code and token_hash paths so reset password takes precedence', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://tariffos.app');
    mockExchangeCodeForSession.mockResolvedValueOnce({
      data: { user: { id: 'usr-rec', email: 'rec@agencia.ve' } },
      error: null,
    });
    mockResolvePostAuthCallbackRedirect.mockResolvedValue('/login?mode=reset');

    const codeRes = await GET(
      new Request(
        'http://localhost:3000/auth/callback?code=rec-code&type=recovery&next=%2Flogin%3Fmode%3Dreset',
      ),
    );
    expect(mockResolvePostAuthCallbackRedirect).toHaveBeenCalledWith({
      userId: 'usr-rec',
      userEmail: 'rec@agencia.ve',
      nextPath: '/login?mode=reset',
      isRecovery: true,
    });
    expect(codeRes.headers.get('location')).toBe('https://tariffos.app/login?mode=reset');

    mockVerifyOtp.mockResolvedValueOnce({
      data: { user: { id: 'usr-rec-2', email: 'rec2@agencia.ve' } },
      error: null,
    });
    const otpRes = await GET(
      new Request(
        'http://localhost:3000/auth/callback?token_hash=th_rec&type=recovery&next=%2Fapp',
      ),
    );
    expect(mockResolvePostAuthCallbackRedirect).toHaveBeenCalledWith({
      userId: 'usr-rec-2',
      userEmail: 'rec2@agencia.ve',
      nextPath: '/app',
      isRecovery: true,
    });
    expect(otpRes.headers.get('location')).toBe('https://tariffos.app/login?mode=reset');
  });
});
