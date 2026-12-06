import { db } from '@tariffos/database';
import {
  ApprovalWorkflowModeSchema,
  canSealDossier,
  normalizeAgencyRole,
  type ProcessActivityAction,
  type ProcessActivityEvent,
} from '@tariffos/shared-types';
import { resolveCloudTenantContext } from '@/lib/agent/cloud-session';
import {
  mapSessionRowToWorkspaceThread,
  MAX_PROCESS_EVENTS,
  parseSessionMeta,
  ThreadPatchSchema,
} from '@/lib/workspace/thread-api-helpers';
import {
  attachLiveFilingsToThreads,
  findLiveBatchFilings,
} from '@/lib/workspace/thread-filing-hydration';

function resolvePatchAction(patch: {
  operationalStatus?: string;
  assignedToUserId?: string | null;
  status?: string;
}): ProcessActivityAction | null {
  if (patch.operationalStatus === 'approved') return 'approved';
  if (patch.operationalStatus === 'in_review') return 'review_requested';
  if (patch.status === 'archived' || patch.operationalStatus === 'archived') return 'archived';
  if (patch.assignedToUserId) return 'assigned';
  return null;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await resolveCloudTenantContext();
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const tenantDb = db.forTenant(auth.context.tenantId);
  const session = await tenantDb.classificationSession.findFirst({
    where: { id, tenantId: auth.context.tenantId },
    include: { messages: { orderBy: { createdAt: 'asc' } } },
  });

  if (!session) return Response.json({ error: 'Session not found' }, { status: 404 });
  if (session.tenantId && session.tenantId !== auth.context.tenantId) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  const mapped = mapSessionRowToWorkspaceThread(session, true);
  const liveFilings = await findLiveBatchFilings(tenantDb, auth.context.tenantId);
  const [hydrated] = attachLiveFilingsToThreads([mapped], [session], liveFilings);
  return Response.json({ thread: hydrated ?? mapped });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const auth = await resolveCloudTenantContext();
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = ThreadPatchSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
  }

  const tenantDb = db.forTenant(auth.context.tenantId);
  const patch = parsed.data;
  if (patch.operationalStatus === 'approved') {
    const role = normalizeAgencyRole(auth.context.role);
    const tenant = await tenantDb.tenant.findUnique({
      where: { id: auth.context.tenantId },
      select: {
        approvalWorkflowMode: true,
        billingStatus: true,
        plan: { select: { name: true, features: true } },
      },
    });
    const isUnlimitedPlan =
      tenant?.plan?.name?.trim().toLowerCase() === 'tariffos_internal' ||
      Boolean(
        tenant?.plan?.features &&
          typeof tenant.plan.features === 'object' &&
          (tenant.plan.features as Record<string, unknown>).unlimited === true,
      );
    if (tenant?.billingStatus === 'TRIALING' && !isUnlimitedPlan) {
      return Response.json(
        { error: 'El sellado oficial con firma requiere activar el Piloto Operativo o Plan Agencia.' },
        { status: 403 },
      );
    }
    const parsedTenantMode = ApprovalWorkflowModeSchema.safeParse(tenant?.approvalWorkflowMode);
    const effectiveMode = parsedTenantMode.success
      ? parsedTenantMode.data
      : (patch.workflowMode ?? 'agent_decides');
    if (!canSealDossier(role, effectiveMode)) {
      return Response.json(
        { error: 'Analysts cannot seal dossiers when always_review mode is active.' },
        { status: 403 },
      );
    }
  }

  const existing = await tenantDb.classificationSession.findFirst({
    where: { id, tenantId: auth.context.tenantId },
    select: { id: true, tenantId: true, description: true },
  });
  if (!existing) return Response.json({ error: 'Session not found' }, { status: 404 });
  if (existing.tenantId && existing.tenantId !== auth.context.tenantId) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  const existingMeta = parseSessionMeta(existing.description);
  const action = resolvePatchAction(patch);
  const nextEvents: ProcessActivityEvent[] = [...(existingMeta.events ?? [])];
  if (action) {
    nextEvents.push({
      id: `evt-${Date.now()}`,
      action,
      actorName: patch.actorName ?? auth.context.userEmail?.split('@')[0] ?? 'Operador',
      actorUserId: auth.context.userId,
      ...(patch.targetName ? { targetName: patch.targetName } : {}),
      ...(patch.note ? { note: patch.note } : {}),
      createdAt: new Date().toISOString(),
    });
  }
  const boundedEvents = nextEvents.slice(-MAX_PROCESS_EVENTS);
  const nextStatus = patch.status ?? existingMeta.status;
  const shouldWriteMeta = patch.status !== undefined || Boolean(action);
  const updatedDescription = shouldWriteMeta
    ? JSON.stringify({
        jurisdictionId: existingMeta.jurisdictionId,
        status: nextStatus,
        ...(existingMeta.eveSessionId ? { eveSessionId: existingMeta.eveSessionId } : {}),
        ...(existingMeta.activeBatchJob ? { activeBatchJob: existingMeta.activeBatchJob } : {}),
        ...(boundedEvents.length > 0 ? { events: boundedEvents } : {}),
      })
    : undefined;

  const updated = await tenantDb.classificationSession.update({
    where: { id },
    data: {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.processKind !== undefined ? { processKind: patch.processKind } : {}),
      ...(patch.operationalStatus !== undefined
        ? { operationalStatus: patch.operationalStatus }
        : {}),
      ...(patch.clientRef !== undefined ? { clientRef: patch.clientRef } : {}),
      ...(patch.assignedToUserId !== undefined
        ? { assignedToUserId: patch.assignedToUserId }
        : {}),
      ...(patch.status !== undefined
        ? { status: patch.status === 'archived' ? 'ARCHIVED' : 'ACTIVE' }
        : {}),
      ...(updatedDescription !== undefined ? { description: updatedDescription } : {}),
    },
  });

  return Response.json({ ok: true, thread: mapSessionRowToWorkspaceThread(updated, false) });
}
