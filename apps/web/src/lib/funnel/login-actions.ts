import type { SubscriptionBillingCycle } from '@tariffos/shared-types';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  buildAuthCallbackUrl,
  resolveBrowserAuthOrigin,
  sanitizeNextPath,
  sanitizeRelativeNextPath,
} from './auth-origin';
import {
  readMockProfile,
  readSelectedPlan,
  saveFunnelSession,
} from './funnel-storage';
import { isEmailNotConfirmedError, translateSupabaseAuthError } from './auth-errors';
import { validateSignupCredentials } from './password-policy';

export type AuthTab = 'signin' | 'signup';

export { sanitizeRelativeNextPath };

export function resolveSafeNext(raw: string | null | undefined): string | null {
  return sanitizeRelativeNextPath(raw);
}

export function resolveLoginNextPath(params: {
  next?: string;
  plan?: string;
  cycle?: string;
}): string {
  const safeNext = sanitizeRelativeNextPath(params.next);
  if (safeNext) return safeNext;
  if (params.plan) {
    const cycleSuffix =
      params.cycle === 'annual' || params.cycle === 'monthly'
        ? `&cycle=${encodeURIComponent(params.cycle)}`
        : '';
    return `/onboarding?plan=${encodeURIComponent(params.plan)}${cycleSuffix}`;
  }
  return '/app';
}

export function parseBillingCycle(raw: string | null): SubscriptionBillingCycle {
  return raw === 'annual' ? 'annual' : 'monthly';
}

export function resolvePostLoginDestination(params: {
  urlNext: string | null;
  urlPlan: string | null;
  urlCycle: SubscriptionBillingCycle;
  isNewUser: boolean;
  isCloud?: boolean;
}): string {
  if (params.urlNext) return params.urlNext;
  if (params.isCloud && !params.isNewUser) {
    return '/app';
  }
  const storedPlan = params.urlPlan
    ? { planId: params.urlPlan, billingCycle: params.urlCycle }
    : readSelectedPlan();

  if (params.isNewUser || !readMockProfile()?.onboardingCompleted) {
    if (storedPlan) {
      return `/onboarding?plan=${encodeURIComponent(storedPlan.planId)}&cycle=${storedPlan.billingCycle}`;
    }
    return '/onboarding';
  }
  return '/app';
}

export async function executeGoogleAuth(params: {
  isCloud: boolean;
  destination: string;
}): Promise<{ error: string | null; shouldNavigate: boolean }> {
  if (params.isCloud) {
    const supabase = createSupabaseBrowserClient();
    const redirectTo = buildAuthCallbackUrl(resolveBrowserAuthOrigin(), params.destination);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    return {
      error: error ? translateSupabaseAuthError(error.message) : null,
      shouldNavigate: false,
    };
  }

  saveFunnelSession({
    userId: 'local-google-user',
    email: 'demo.google@tariffos.app',
    fullName: 'Agente Demo',
    provider: 'google',
  });
  return { error: null, shouldNavigate: true };
}

export interface EmailAuthResult {
  error: string | null;
  requiresEmailConfirmation?: boolean;
  emailNotConfirmed?: boolean;
}

export async function executeEmailAuth(params: {
  isCloud: boolean;
  tab: AuthTab;
  email: string;
  password: string;
  fullName: string;
  destination?: string;
}): Promise<EmailAuthResult> {
  const cleanEmail = params.email.trim();
  if (params.tab === 'signup') {
    const validationError = validateSignupCredentials({
      fullName: params.fullName,
      email: cleanEmail,
      password: params.password,
    });
    if (validationError) {
      return { error: validationError, requiresEmailConfirmation: false };
    }
  }

  if (params.isCloud) {
    const supabase = createSupabaseBrowserClient();
    if (params.tab === 'signup') {
      const targetNext = sanitizeNextPath(params.destination, '/onboarding');
      const emailRedirectTo = buildAuthCallbackUrl(resolveBrowserAuthOrigin(), targetNext);
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: params.password,
        options: {
          emailRedirectTo,
          data: { full_name: params.fullName.trim() },
        },
      });
      if (error) {
        return { error: translateSupabaseAuthError(error.message) };
      }
      if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
        return {
          error: 'Este correo ya está registrado. Inicia sesión o recupera tu contraseña.',
        };
      }
      return {
        error: null,
        requiresEmailConfirmation: !data.session,
      };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: params.password,
    });
    if (error) {
      return {
        error: translateSupabaseAuthError(error.message),
        requiresEmailConfirmation: false,
        emailNotConfirmed: isEmailNotConfirmedError(error.message),
      };
    }
    return { error: null, requiresEmailConfirmation: false, emailNotConfirmed: false };
  }

  saveFunnelSession({
    userId: `local-${cleanEmail}`,
    email: cleanEmail,
    fullName: params.fullName.trim() || cleanEmail.split('@')[0] || 'Operador',
    provider: 'email',
  });
  return { error: null, requiresEmailConfirmation: false };
}

export async function executePasswordReset(params: {
  isCloud: boolean;
  email: string;
}): Promise<{ error: string | null; info: string | null }> {
  const cleanEmail = params.email.trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return {
      error: 'Escribe tu correo primero para enviarte el enlace de recuperación.',
      info: null,
    };
  }
  if (params.isCloud) {
    const supabase = createSupabaseBrowserClient();
    const redirectTo = buildAuthCallbackUrl(resolveBrowserAuthOrigin(), '/login?mode=reset');
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo,
    });
    if (error) {
      return {
        error:
          'No pudimos enviar el enlace de recuperación en este momento. Escríbenos a soporte@haforis.com para restablecer tu acceso.',
        info: null,
      };
    }
  }
  return {
    error: null,
    info: 'Enviamos instrucciones de recuperación a tu correo.',
  };
}

export async function executeResendConfirmation(params: {
  isCloud: boolean;
  email: string;
  destination?: string;
}): Promise<{ error: string | null; info: string | null }> {
  const cleanEmail = params.email.trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return {
      error: 'Ingresa tu correo electrónico para reenviar el enlace de confirmación.',
      info: null,
    };
  }
  if (params.isCloud) {
    const supabase = createSupabaseBrowserClient();
    const targetNext = sanitizeNextPath(params.destination, '/onboarding');
    const emailRedirectTo = buildAuthCallbackUrl(resolveBrowserAuthOrigin(), targetNext);
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
      options: { emailRedirectTo },
    });
    if (error) {
      return { error: translateSupabaseAuthError(error.message), info: null };
    }
  }
  return {
    error: null,
    info: `Reenviamos el enlace de confirmación a ${cleanEmail}. Revisa tu bandeja de entrada o spam.`,
  };
}

export async function executePasswordUpdate(params: {
  isCloud: boolean;
  password: string;
  confirmPassword: string;
}): Promise<{ error: string | null }> {
  const validationError = validateSignupCredentials({
    fullName: 'Usuario',
    email: 'recovery@tariffos.local',
    password: params.password,
    confirmPassword: params.confirmPassword,
  });
  if (validationError) {
    return { error: validationError };
  }
  if (params.isCloud) {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.updateUser({ password: params.password });
    if (error) {
      return { error: translateSupabaseAuthError(error.message) };
    }
  }
  return { error: null };
}
