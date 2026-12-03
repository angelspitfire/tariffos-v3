import { classifyThreadIntent, defaultProvider } from '@tariffos/agent';
import { db, type Prisma } from '@tariffos/database';
import {
  ProcessKindSchema,
  type ProcessKind,
  type ThreadTriageDecision,
} from '@tariffos/shared-types';
import type { z } from 'zod';
import { getDecisionProviderFlag } from '@/lib/flags/pipeline-flags';
import { parseSessionMeta, type ThreadPayloadSchema } from './thread-api-helpers';
import {
  buildTriageInputFromRawMessages,
  resolveEffectiveOperationalStatus,
} from './thread-api-triage';

export type ThreadUpsertPayload = z.infer<typeof ThreadPayloadSchema>;

export interface ExistingSessionSnapshot {
  tenantId: string | null;
  processKind: string | null;
  clientRef: string | null;
  description: string | null;
}

export function isPrismaUniqueConstraintError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: unknown }).code === 'P2002',
  );
}

/**
 * Computes System 1 triage + session metadata and replaces thread + messages
 * inside a single `db.forTenant(tenantId).$tenantTransaction`.
 */
export async function upsertWorkspaceThread(params: {
  tenantId: string;
  userId: string;
  thread: ThreadUpsertPayload;
  existing: ExistingSessionSnapshot | null;
}): Promise<{ triage: ThreadTriageDecision | null }> {
  const { tenantId, userId, thread, existing } = params;
  const existingKind = ProcessKindSchema.safeParse(existing?.processKind);
  const previousKind: ProcessKind | undefined = existingKind.success ? existingKind.data : undefined;
  const {
    triageInput,
    primaryHsCode: derivedHs,
    itemProgress: derivedProgress,
  } = buildTriageInputFromRawMessages(thread.messages, previousKind);

  let triage: ThreadTriageDecision | null = null;
  if (!thread.processKind) {
    const mode = await getDecisionProviderFlag({ tenant: { id: tenantId }, user: { id: userId } });
    triage = await classifyThreadIntent(triageInput, defaultProvider(mode));
  }

  const effectiveKind = thread.processKind ?? triage?.processKind ?? previousKind ?? 'single_ruling';
  const effectiveStatus = resolveEffectiveOperationalStatus(
    thread.operationalStatus,
    triage,
    thread.status === 'archived',
  );
  const existingMeta = parseSessionMeta(existing?.description ?? null);
  const nextActiveBatch =
    thread.activeBatchJob !== undefined ? thread.activeBatchJob : existingMeta.activeBatchJob;
  const sessionMeta = JSON.stringify({
    jurisdictionId: thread.jurisdictionId,
    status: thread.status,
    ...(thread.eveSessionId ?? existingMeta.eveSessionId
      ? { eveSessionId: thread.eveSessionId ?? existingMeta.eveSessionId }
      : {}),
    ...(nextActiveBatch ? { activeBatchJob: nextActiveBatch } : {}),
    ...(existingMeta.events?.length ? { events: existingMeta.events } : {}),
  });
  const effectiveClientRef =
    thread.clientRef !== undefined ? thread.clientRef : (existing?.clientRef ?? null);
  const effectiveHsCode = thread.primaryHsCode !== undefined ? thread.primaryHsCode : derivedHs;
  const effectiveProgress = (
    thread.itemProgress !== undefined ? thread.itemProgress : derivedProgress
  ) as Prisma.InputJsonValue | undefined;

  await db.forTenant(tenantId).$tenantTransaction(async (tx) => {
    await tx.classificationSession.upsert({
      where: { id: thread.id },
      update: {
        title: thread.title,
        description: sessionMeta,
        status: thread.status === 'archived' ? 'ARCHIVED' : 'ACTIVE',
        processKind: effectiveKind,
        operationalStatus: effectiveStatus,
        ...(effectiveClientRef !== undefined ? { clientRef: effectiveClientRef } : {}),
        ...(effectiveHsCode !== undefined ? { primaryHsCode: effectiveHsCode } : {}),
        ...(effectiveProgress !== undefined ? { itemProgressJson: effectiveProgress } : {}),
        ...(nextActiveBatch?.filingId ? { filingId: nextActiveBatch.filingId } : {}),
        ...(thread.assignedToUserId !== undefined ? { assignedToUserId: thread.assignedToUserId } : {}),
      },
      create: {
        id: thread.id,
        tenantId,
        title: thread.title,
        description: sessionMeta,
        status: thread.status === 'archived' ? 'ARCHIVED' : 'ACTIVE',
        processKind: effectiveKind,
        operationalStatus: effectiveStatus,
        clientRef: effectiveClientRef,
        primaryHsCode: effectiveHsCode,
        ...(effectiveProgress !== undefined ? { itemProgressJson: effectiveProgress } : {}),
        ...(nextActiveBatch?.filingId ? { filingId: nextActiveBatch.filingId } : {}),
        createdByUserId: userId,
        assignedToUserId: thread.assignedToUserId ?? null,
      },
    });

    await tx.chatMessage.deleteMany({ where: { sessionId: thread.id, tenantId } });
    if (thread.messages.length > 0) {
      await tx.chatMessage.createMany({
        data: thread.messages.map((m, idx) => ({
          id: `${thread.id}_msg_${typeof m.id === 'string' ? m.id : idx}`,
          sessionId: thread.id,
          tenantId,
          role: typeof m.role === 'string' ? m.role : 'user',
          content: JSON.stringify(m),
        })),
      });
    }
  });

  return { triage };
}
