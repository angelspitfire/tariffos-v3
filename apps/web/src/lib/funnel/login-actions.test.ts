import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  executeEmailAuth,
  executePasswordReset,
  executePasswordUpdate,
  executeResendConfirmation,
  resolveLoginNextPath,
  resolvePostLoginDestination,
} from './login-actions';

const mockSignUp = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockResetPasswordForEmail = vi.fn();
const mockUpdateUser = vi.fn();
const mockResend = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  createSupabaseBrowserClient: () => ({
    auth: {
      signUp: mockSignUp,
      signInWithPassword: mockSignInWithPassword,
      resetPasswordForEmail: mockResetPasswordForEmail,
      updateUser: mockUpdateUser,
      resend: mockResend,
    },
  }),
}));

describe('login-actions cloud redirects', () => {
  beforeEach(() => {
    mockSignUp.mockReset();
    mockSignInWithPassword.mockReset();
    mockResetPasswordForEmail.mockReset();
    mockUpdateUser.mockReset();
    mockResend.mockReset();
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://tariffos.app');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('passes non-localhost emailRedirectTo to supabase.auth.signUp and flags pending email confirmation', async () => {
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: 'usr-1', identities: [{ id: 'id-1' }] },
        session: null,
      },
      error: null,
    });

    const result = await executeEmailAuth({
      isCloud: true,
      tab: 'signup',
      email: 'agente@agencia.ve',
      password: 'ClaveSegura!2026',
      fullName: 'María González',
      destination: '/onboarding?plan=pilot&cycle=monthly',
    });

    expect(mockSignUp).toHaveBeenCalledWith({
      email: 'agente@agencia.ve',
      password: 'ClaveSegura!2026',
      options: {
        emailRedirectTo:
          'https://tariffos.app/auth/callback?next=%2Fonboarding%3Fplan%3Dpilot%26cycle%3Dmonthly',
        data: { full_name: 'María González' },
      },
    });
    expect(result).toEqual({
      error: null,
      requiresEmailConfirmation: true,
    });
  });

  it('returns error when Supabase returns an obfuscated duplicate user on signup (empty identities)', async () => {
    mockSignUp.mockResolvedValue({
      data: {
        user: { id: 'usr-existing', identities: [] },
        session: null,
      },
      error: null,
    });

    const result = await executeEmailAuth({
      isCloud: true,
      tab: 'signup',
      email: 'existente@agencia.ve',
      password: 'ClaveSegura!2026',
      fullName: 'María González',
      destination: '/onboarding',
    });

    expect(result.error).toMatch(/ya está registrado/i);
  });

  it('sends password reset redirect through public origin callback instead of localhost', async () => {
    mockResetPasswordForEmail.mockResolvedValue({ data: {}, error: null });

    const result = await executePasswordReset({
      isCloud: true,
      email: 'agente@agencia.ve',
    });

    expect(mockResetPasswordForEmail).toHaveBeenCalledWith('agente@agencia.ve', {
      redirectTo: 'https://tariffos.app/auth/callback?next=%2Flogin%3Fmode%3Dreset',
    });
    expect(result.error).toBeNull();
  });

  it('returns an actionable Spanish fallback referencing soporte@haforis.com when password reset fails', async () => {
    mockResetPasswordForEmail.mockResolvedValue({
      data: null,
      error: { message: 'Error sending recovery email' },
    });

    const result = await executePasswordReset({
      isCloud: true,
      email: 'agente@agencia.ve',
    });

    expect(result.info).toBeNull();
    expect(result.error).toMatch(/soporte@haforis\.com/i);
  });

  it('routes returning cloud users on signin directly to /app even without localStorage mock profile', () => {
    const dest = resolvePostLoginDestination({
      urlNext: null,
      urlPlan: null,
      urlCycle: 'monthly',
      isNewUser: false,
      isCloud: true,
    });
    expect(dest).toBe('/app');
  });

  it('translates Supabase Invalid login credentials to Spanish', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    });

    const result = await executeEmailAuth({
      isCloud: true,
      tab: 'signin',
      email: 'agente@agencia.ve',
      password: 'wrong-password',
      fullName: '',
    });

    expect(result.error).toMatch(/correo o contraseña incorrectos/i);
    expect(result.emailNotConfirmed).toBe(false);
  });

  it('flags emailNotConfirmed when Supabase rejects unconfirmed signin', async () => {
    mockSignInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Email not confirmed' },
    });

    const result = await executeEmailAuth({
      isCloud: true,
      tab: 'signin',
      email: 'agente@agencia.ve',
      password: 'ClaveSegura!2026',
      fullName: '',
    });

    expect(result.error).toMatch(/no ha sido confirmado/i);
    expect(result.emailNotConfirmed).toBe(true);
  });

  it('resends signup confirmation email via Supabase auth.resend', async () => {
    mockResend.mockResolvedValue({ data: {}, error: null });

    const result = await executeResendConfirmation({
      isCloud: true,
      email: 'agente@agencia.ve',
      destination: '/onboarding',
    });

    expect(mockResend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'agente@agencia.ve',
      options: {
        emailRedirectTo: 'https://tariffos.app/auth/callback?next=%2Fonboarding',
      },
    });
    expect(result.error).toBeNull();
    expect(result.info).toMatch(/reenviamos/i);
  });

  it('updates user password in recovery mode after validating policy', async () => {
    mockUpdateUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });

    const weak = await executePasswordUpdate({
      isCloud: true,
      password: '123',
      confirmPassword: '123',
    });
    expect(weak.error).toMatch(/política de seguridad/i);
    expect(mockUpdateUser).not.toHaveBeenCalled();

    const mismatch = await executePasswordUpdate({
      isCloud: true,
      password: 'ClaveSegura!2026',
      confirmPassword: 'OtraClave!2026',
    });
    expect(mismatch.error).toMatch(/no coinciden/i);

    const ok = await executePasswordUpdate({
      isCloud: true,
      password: 'ClaveSegura!2026',
      confirmPassword: 'ClaveSegura!2026',
    });
    expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'ClaveSegura!2026' });
    expect(ok.error).toBeNull();
  });

  it('resolves login nextPath preserving explicit next and forwarding plan/cycle when next is absent', () => {
    expect(
      resolveLoginNextPath({ next: '/activate-plan?plan=agencia', plan: 'pilot', cycle: 'monthly' }),
    ).toBe('/activate-plan?plan=agencia');
    expect(resolveLoginNextPath({ plan: 'pilot', cycle: 'annual' })).toBe(
      '/onboarding?plan=pilot&cycle=annual',
    );
    expect(resolveLoginNextPath({ plan: 'trial' })).toBe('/onboarding?plan=trial');
    expect(resolveLoginNextPath({})).toBe('/app');
  });
});
