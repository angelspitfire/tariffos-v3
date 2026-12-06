import { db } from '@tariffos/database';
import { isPlatformAdminRole, normalizePlatformRole } from '@tariffos/runtime';
import { ExpressOnboardingSchema, isBootstrapAdminEmail } from '@/lib/funnel/onboarding-schema';
import { provisionOnboardingTenant } from '@/lib/funnel/onboarding-tenant-provisioning';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = ExpressOnboardingSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
  }
  const data = parsed.data;

  if (!isCloudModeEnabled()) {
    return Response.json(
      {
        ok: true,
        mode: 'offline',
        profile: {
          id: 'offline-user',
          fullName: data.fullName,
          companyName: data.companyName,
          role: data.role,
          brokerLicense: data.brokerLicense,
          defaultCustomsOffice: data.defaultCustomsOffice ?? '5001 - LA GUAIRA',
          approvalWorkflowMode: data.approvalWorkflowMode,
          defaultIncoterm: data.defaultIncoterm,
          preferredCurrency: data.preferredCurrency,
        },
        tenant: {
          id: 'offline-tenant',
          name: data.companyName,
          taxId: data.taxId,
          countryCode: data.countryCode,
          isOnboarded: true,
        },
      },
      { status: 200 },
    );
  }

  const user = await getAuthenticatedUser();
  if (!user) return Response.json({ error: 'Authentication required' }, { status: 401 });

  const systemDb = db.forSystem();
  const normalizedEmail = user.email?.trim().toLowerCase() ?? null;
  const adminEntry = normalizedEmail
    ? await systemDb.platformAdmin?.findUnique({
        where: { email: normalizedEmail },
        select: { role: true, isActive: true },
      })
    : null;

  const profile = await systemDb.userProfile.upsert({
    where: { id: user.id },
    update: {
      fullName: data.fullName,
      companyName: data.companyName,
      position: data.role,
      brokerLicense: data.brokerLicense || null,
      defaultCustomsOffice: data.defaultCustomsOffice,
      defaultIncoterm: data.defaultIncoterm,
      preferredCurrency: data.preferredCurrency,
      approvalWorkflowMode: data.approvalWorkflowMode,
    },
    create: {
      id: user.id,
      fullName: data.fullName,
      companyName: data.companyName,
      position: data.role,
      brokerLicense: data.brokerLicense || null,
      defaultCustomsOffice: data.defaultCustomsOffice ?? '5001 - LA GUAIRA',
      defaultIncoterm: data.defaultIncoterm,
      preferredCurrency: data.preferredCurrency,
      approvalWorkflowMode: data.approvalWorkflowMode,
      ...(adminEntry?.isActive ? { role: normalizePlatformRole(adminEntry.role) } : {}),
    },
  });

  const isPlatformAdmin =
    Boolean(adminEntry?.isActive && isPlatformAdminRole(normalizePlatformRole(adminEntry.role))) ||
    isPlatformAdminRole(normalizePlatformRole(profile?.role)) ||
    isBootstrapAdminEmail(normalizedEmail);

  const existingMembership = await systemDb.membership.findFirst({
    where: { userId: user.id },
    select: {
      tenantId: true,
      tenant: { select: { billingStatus: true, planId: true, billingLimit: true } },
    },
  });

  const provisioned = await provisionOnboardingTenant({
    systemDb,
    user,
    data,
    isPlatformAdmin,
    existingMembership,
  });

  if (provisioned.seatLimitExhausted) {
    return Response.json(
      {
        error:
          'Los cupos de Prueba Gratis se agotaron por ahora. Selecciona Piloto Operativo o Agencia para continuar.',
      },
      { status: 409 },
    );
  }

  const skipPaymentActivation =
    isPlatformAdmin ||
    provisioned.tenant?.billingStatus === 'ACTIVE' ||
    provisioned.tenant?.billingStatus === 'TRIALING';

  return Response.json(
    { ok: true, mode: 'cloud', profile, tenant: provisioned.tenant, skipPaymentActivation },
    { status: 200 },
  );
}
