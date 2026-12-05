'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SAAS_PLANS } from '@tariffos/shared-types';
import { isCloudModeEnabled, isGoogleOAuthEnabled } from '@/lib/runtime-config';
import { readPendingQuery, readSelectedPlan, saveSelectedPlan } from '@/lib/funnel/funnel-storage';
import {
  executeEmailAuth,
  executeGoogleAuth,
  executePasswordReset,
  executePasswordUpdate,
  executeResendConfirmation,
  parseBillingCycle,
  resolvePostLoginDestination,
  sanitizeRelativeNextPath,
  type AuthTab,
} from '@/lib/funnel/login-actions';
import { validateSignupCredentials } from '@/lib/funnel/password-policy';
import { FunnelButton } from '../atoms/FunnelButton';
import { FunnelCard } from '../atoms/FunnelCard';
import { GoogleLogo } from '../atoms/GoogleLogo';
import { LoginCardFooter } from '../molecules/LoginCardFooter';
import { LoginContextBanners } from '../molecules/LoginContextBanners';
import { LoginEmailForm } from '../molecules/LoginEmailForm';
import { ResetPasswordForm } from '../molecules/ResetPasswordForm';

export interface LoginCardProps {
  cloudMode?: boolean;
  googleOAuthEnabled?: boolean;
  initialMode?: AuthTab | 'reset';
  nextPath?: string;
}

const AUTH_TABS = [
  { id: 'signin', label: 'Iniciar sesión' },
  { id: 'signup', label: 'Crear cuenta' },
] as const;

export function LoginCard({ cloudMode, googleOAuthEnabled, initialMode = 'signin', nextPath }: LoginCardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isCloud = cloudMode ?? isCloudModeEnabled();
  const showGoogleAuth = googleOAuthEnabled ?? isGoogleOAuthEnabled(isCloud);
  const urlMode = searchParams.get('mode');
  const initialIsReset = initialMode === 'reset' || urlMode === 'reset';

  const [isResetMode, setIsResetMode] = useState(initialIsReset);
  const [tab, setTab] = useState<AuthTab>(initialMode === 'signup' ? 'signup' : 'signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);

  const urlNext = sanitizeRelativeNextPath(nextPath) ?? sanitizeRelativeNextPath(searchParams.get('next'));
  const urlPlan = searchParams.get('plan');
  const urlCycle = parseBillingCycle(searchParams.get('cycle'));
  const callbackError = searchParams.get('error');

  const nextQueryIndex = urlNext?.indexOf('?') ?? -1;
  const nextParams = nextQueryIndex >= 0 ? new URLSearchParams(urlNext?.slice(nextQueryIndex + 1)) : null;
  const effectivePlanId = urlPlan ?? nextParams?.get('plan') ?? readSelectedPlan()?.planId ?? null;
  const effectivePlan =
    (tab === 'signup' || urlPlan || urlNext?.startsWith('/onboarding')) && effectivePlanId
      ? SAAS_PLANS.find((p) => p.planId === effectivePlanId && !p.customPricing)
      : undefined;

  useEffect(() => {
    setIsResetMode(initialMode === 'reset' || urlMode === 'reset');
  }, [initialMode, urlMode]);

  useEffect(() => {
    setPendingQuery(readPendingQuery());
    if (urlPlan) saveSelectedPlan(urlPlan, urlCycle);
    if (callbackError === 'auth_callback_failed') {
      setError('El enlace de verificación expiró o no es válido. Solicita uno nuevo o inicia sesión.');
    }
  }, [urlPlan, urlCycle, callbackError]);

  const destination = resolvePostLoginDestination({
    urlNext,
    urlPlan,
    urlCycle,
    isNewUser: tab === 'signup',
    isCloud,
  });

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    setCanResendConfirmation(false);
    setIsLoading(true);
    try {
      const result = await executeGoogleAuth({ isCloud, destination });
      if (result.error) setError(result.error);
      else if (result.shouldNavigate) router.push(destination);
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setInfo(null);
    setCanResendConfirmation(false);

    if (tab === 'signup') {
      const signupError = validateSignupCredentials({ fullName, email, password, confirmPassword });
      if (signupError) return setError(signupError);
    } else if (!email.trim().includes('@') || password.length === 0) {
      return setError('Ingresa tu correo electrónico y tu contraseña.');
    }

    setError(null);
    setIsLoading(true);
    try {
      const result = await executeEmailAuth({ isCloud, tab, email, password, fullName, destination });
      if (result.error) {
        setError(result.error);
        if (result.emailNotConfirmed) setCanResendConfirmation(true);
      } else if (result.requiresEmailConfirmation) {
        setPassword('');
        setConfirmPassword('');
        setCanResendConfirmation(true);
        setInfo(`Te enviamos un enlace de confirmación a ${email.trim()}. Confirma tu correo para activar tu cuenta y continuar.`);
      } else {
        router.push(destination);
        if (isCloud) router.refresh();
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setInfo(null);
    setCanResendConfirmation(false);
    setIsLoading(true);
    try {
      const result = await executePasswordReset({ isCloud, email });
      if (result.error) setError(result.error);
      if (result.info) setInfo(result.info);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    setError(null);
    setInfo(null);
    setIsLoading(true);
    try {
      const result = await executeResendConfirmation({ isCloud, email, destination });
      if (result.error) setError(result.error);
      if (result.info) setInfo(result.info);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (error) setError(null);
  };

  const handleConfirmPasswordChange = (value: string) => {
    setConfirmPassword(value);
    if (error) setError(null);
  };

  const handlePasswordUpdate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const result = await executePasswordUpdate({ isCloud, password, confirmPassword });
      if (result.error) setError(result.error);
      else {
        router.push(destination);
        if (isCloud) router.refresh();
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <FunnelCard padding="p-6" className="space-y-5 shadow-xs">
        <div className="space-y-1.5">
          <h1 className="text-xl font-bold tracking-tight text-ink-primary">
            {isResetMode ? 'Nueva contraseña' : tab === 'signin' ? 'Inicia sesión en Haforis' : 'Crea tu cuenta en Haforis'}
          </h1>
          <p className="text-xs text-ink-muted">
            {isResetMode
              ? 'Define una nueva contraseña segura para recuperar el acceso a tu cuenta.'
              : 'Accede a tu estación arancelaria, expedientes y dictámenes técnicos RGI.'}
          </p>
        </div>

        {isResetMode ? (
          <ResetPasswordForm
            password={password}
            confirmPassword={confirmPassword}
            isLoading={isLoading}
            error={error}
            onPasswordChange={handlePasswordChange}
            onConfirmPasswordChange={handleConfirmPasswordChange}
            onSubmit={handlePasswordUpdate}
            onBackToSignIn={() => { setIsResetMode(false); setError(null); setPassword(''); setConfirmPassword(''); }}
          />
        ) : (
          <>
            <LoginContextBanners effectivePlan={effectivePlan} pendingQuery={pendingQuery} />
            <div role="tablist" aria-label="Modo de acceso" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-subtle p-1">
              {AUTH_TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => { setTab(item.id); setError(null); setInfo(null); setCanResendConfirmation(false); }}
                  className={`cursor-pointer rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                    tab === item.id ? 'bg-surface-panel text-ink-primary shadow-xs' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {showGoogleAuth ? (
              <>
                <FunnelButton type="button" variant="outline" size="lg" className="w-full" isLoading={isLoading} leftIcon={<GoogleLogo />} onClick={handleGoogleSignIn}>
                  Continuar con Google
                </FunnelButton>
                <div className="relative flex items-center">
                  <div className="flex-1 border-t border-border-subtle" />
                  <span className="px-3 text-[11px] text-ink-muted">o con tu correo</span>
                  <div className="flex-1 border-t border-border-subtle" />
                </div>
              </>
            ) : null}

            <LoginEmailForm
              tab={tab} fullName={fullName} email={email} password={password} confirmPassword={confirmPassword}
              isLoading={isLoading} error={error} info={info} showResendConfirmation={canResendConfirmation}
              onFullNameChange={setFullName} onEmailChange={setEmail} onPasswordChange={handlePasswordChange}
              onConfirmPasswordChange={handleConfirmPasswordChange} onSubmit={handleEmailSubmit}
              onPasswordReset={handlePasswordReset} onResendConfirmation={handleResendConfirmation}
            />
          </>
        )}
      </FunnelCard>
      <LoginCardFooter isCloud={isCloud} onLocalTrial={() => router.push('/app')} />
    </div>
  );
}
