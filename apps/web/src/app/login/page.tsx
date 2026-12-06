import { Suspense } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { BrandMark } from '@/components/funnel/atoms/BrandMark';
import { LoginCard } from '@/components/funnel/organisms/LoginCard';
import { isGoogleOAuthFlagEnabled } from '@/lib/flags';
import { resolveLoginNextPath } from '@/lib/funnel/login-actions';
import { resolvePostAuthCallbackRedirect } from '@/lib/funnel/server-account-gate';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Iniciar sesión | Haforis',
  robots: { index: false, follow: false },
};

interface LoginPageProps {
  searchParams: Promise<{
    next?: string;
    mode?: string;
    plan?: string;
    cycle?: string;
  }>;
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const [params, googleOAuthEnabled] = await Promise.all([
    searchParams,
    isGoogleOAuthFlagEnabled(),
  ]);
  const initialMode =
    params.mode === 'signup' ? 'signup' : params.mode === 'reset' ? 'reset' : 'signin';

  if (initialMode !== 'reset' && isCloudModeEnabled()) {
    const user = await getAuthenticatedUser();
    if (user) {
      const nextPath = resolveLoginNextPath(params);
      const target = await resolvePostAuthCallbackRedirect({
        userId: user.id,
        userEmail: user.email ?? null,
        nextPath,
      });
      redirect(target);
    }
  }

  return (
    <Suspense fallback={null}>
      <LoginCard
        initialMode={initialMode}
        nextPath={params.next}
        googleOAuthEnabled={googleOAuthEnabled}
      />
    </Suspense>
  );
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <main id="workspace-main" className="flex min-h-screen flex-col items-center justify-center bg-surface-app px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <BrandMark />
        </div>
        <Suspense
          fallback={
            <div className="flex h-64 items-center justify-center rounded-2xl border border-border-subtle bg-surface-panel text-xs text-ink-muted">
              Cargando acceso...
            </div>
          }
        >
          <LoginContent {...props} />
        </Suspense>
      </div>
    </main>
  );
}
