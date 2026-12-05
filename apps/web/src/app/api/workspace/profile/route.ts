import { db } from '@tariffos/database';
import {
  UserProfileSettingsSchema,
  canConfigureApprovalPolicy,
  normalizeAgencyRole,
  type UserProfileSettings,
} from '@tariffos/shared-types';
import { isPlatformAdminRole, normalizePlatformRole } from '@tariffos/runtime';
import { resolveCloudTenantContext } from '@/lib/agent/cloud-session';
import {
  downloadBrokerSignatureAsDataUrl,
  uploadBrokerSignature,
} from '@/lib/workspace/signature-storage';
import { DEFAULT_USER_PROFILE } from '@/lib/workspace/types';

function resolveDisplayJobTitle(position: string | null | undefined, role: string | null | undefined): string {
  if (position?.trim()) return position.trim();
  const normalizedRole = normalizePlatformRole(role);
  if (role?.trim() && !isPlatformAdminRole(normalizedRole) && role.trim().toLowerCase() !== 'user') {
    return role.trim();
  }
  return DEFAULT_USER_PROFILE.role;
}

function mapProfileRow(
  row: {
    fullName: string | null;
    companyName: string | null;
    brokerLicense: string | null;
    approvalWorkflowMode: string | null;
    autoOpenCanvas?: boolean | null;
    themePreference?: string | null;
    defaultJurisdictionId?: string | null;
    predictiveSearchEnabled?: boolean | null;
    webEnrichmentEnabled?: boolean | null;
    defaultIncoterm: string | null;
    preferredCurrency: string | null;
    detailLevel: string | null;
    position?: string | null;
    role: string | null;
    updatedAt: Date;
  },
  email: string | null,
  brokerSignatureDataUrl?: string,
  tenantApprovalWorkflowMode?: string | null,
): UserProfileSettings {
  const themePreference =
    row.themePreference === 'dark' || row.themePreference === 'system' ? row.themePreference : 'light';
  return UserProfileSettingsSchema.parse({
    ...DEFAULT_USER_PROFILE,
    email: email ?? DEFAULT_USER_PROFILE.email,
    fullName: row.fullName ?? DEFAULT_USER_PROFILE.fullName,
    companyName: row.companyName ?? DEFAULT_USER_PROFILE.companyName,
    brokerLicense: row.brokerLicense ?? DEFAULT_USER_PROFILE.brokerLicense,
    ...(brokerSignatureDataUrl ? { brokerSignatureDataUrl } : {}),
    role: resolveDisplayJobTitle(row.position, row.role),
    themePreference,
    defaultJurisdictionId: row.defaultJurisdictionId ?? DEFAULT_USER_PROFILE.defaultJurisdictionId,
    approvalWorkflowMode:
      tenantApprovalWorkflowMode ?? row.approvalWorkflowMode ?? DEFAULT_USER_PROFILE.approvalWorkflowMode,
    autoOpenCanvas: row.autoOpenCanvas ?? DEFAULT_USER_PROFILE.autoOpenCanvas,
    predictiveSearchEnabled: row.predictiveSearchEnabled ?? DEFAULT_USER_PROFILE.predictiveSearchEnabled,
    webEnrichmentEnabled: row.webEnrichmentEnabled ?? DEFAULT_USER_PROFILE.webEnrichmentEnabled,
    defaultIncoterm: row.defaultIncoterm ?? DEFAULT_USER_PROFILE.defaultIncoterm,
    preferredCurrency: row.preferredCurrency === 'EUR' ? 'EUR' : 'USD',
    detailLevel:
      row.detailLevel === 'concise' || row.detailLevel === 'exhaustive'
        ? row.detailLevel
        : 'standard',
    updatedAt: row.updatedAt.toISOString(),
  });
}

export async function GET(): Promise<Response> {
  const auth = await resolveCloudTenantContext();
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const [row, tenant] = await Promise.all([
    db.forSystem().userProfile.findUnique({ where: { id: auth.context.userId } }),
    db.forTenant(auth.context.tenantId).tenant.findUnique({
      where: { id: auth.context.tenantId },
      select: { approvalWorkflowMode: true },
    }),
  ]);
  if (!row) return Response.json({ profile: null });

  const brokerSignatureDataUrl = row.signatureStorageKey
    ? await downloadBrokerSignatureAsDataUrl(row.signatureStorageKey).catch(() => undefined)
    : undefined;

  return Response.json({
    profile: mapProfileRow(row, auth.context.userEmail, brokerSignatureDataUrl, tenant?.approvalWorkflowMode),
  });
}

export async function PUT(request: Request): Promise<Response> {
  const auth = await resolveCloudTenantContext();
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = UserProfileSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
  }

  const p = parsed.data;
  let signaturePatch: { signatureStorageKey?: string | null } = {};
  if (p.brokerSignatureDataUrl === '') {
    signaturePatch = { signatureStorageKey: null };
  } else if (p.brokerSignatureDataUrl?.startsWith('data:image/')) {
    const uploadedKey = await uploadBrokerSignature(auth.context.userId, p.brokerSignatureDataUrl).catch(
      () => null,
    );
    if (uploadedKey) {
      signaturePatch = { signatureStorageKey: uploadedKey };
    }
  }

  const canEditPolicy = canConfigureApprovalPolicy(normalizeAgencyRole(auth.context.role));
  const baseData = {
    fullName: p.fullName,
    companyName: p.companyName,
    brokerLicense: p.brokerLicense,
    themePreference: p.themePreference,
    defaultJurisdictionId: p.defaultJurisdictionId,
    autoOpenCanvas: p.autoOpenCanvas,
    predictiveSearchEnabled: p.predictiveSearchEnabled ?? true,
    webEnrichmentEnabled: p.webEnrichmentEnabled ?? true,
    defaultIncoterm: p.defaultIncoterm,
    preferredCurrency: p.preferredCurrency,
    detailLevel: p.detailLevel,
    position: p.role,
    ...signaturePatch,
  };

  if (canEditPolicy) {
    await db.forTenant(auth.context.tenantId).tenant.updateMany({
      where: { id: auth.context.tenantId },
      data: { approvalWorkflowMode: p.approvalWorkflowMode },
    });
  }

  await db.forSystem().userProfile.upsert({
    where: { id: auth.context.userId },
    update: canEditPolicy ? { ...baseData, approvalWorkflowMode: p.approvalWorkflowMode } : baseData,
    create: {
      id: auth.context.userId,
      ...baseData,
      approvalWorkflowMode: canEditPolicy ? p.approvalWorkflowMode : DEFAULT_USER_PROFILE.approvalWorkflowMode,
    },
  });

  return Response.json({ ok: true });
}
