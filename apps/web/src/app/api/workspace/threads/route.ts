import { db } from '@tariffos/database';
import { resolveCloudTenantContext } from '@/lib/agent/cloud-session';
import {
  buildSummaryQuerySpec,
  mapSessionRowToWorkspaceThread,
  ThreadPayloadSchema,
} from '@/lib/workspace/thread-api-helpers';
import {
  isPrismaUniqueConstraintError,
  upsertWorkspaceThread,
} from '@/lib/workspace/thread-api-upsert';
import {
  attachLiveFilingsToThreads,
  findLiveBatchFilings,
} from '@/lib/workspace/thread-filing-hydration';

const DEFAULT_FULL_TAKE = 50;

export async function GET(request: Request): Promise<Response> {
  const auth = await resolveCloudTenantContext();
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const tenantDb = db.forTenant(auth.context.tenantId);
  const params = new URL(request.url).searchParams;
  if (params.get('view') === 'summary') {
    const { where, limit, cursor } = buildSummaryQuerySpec(
      params,
      auth.context.tenantId,
      auth.context.userId,
    );
    const [rows, grouped, liveFilings] = await tenantDb.$tenantTransaction(async (tx) =>
      Promise.all([
        tx.classificationSession.findMany({
          where,
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        }),
        tx.classificationSession.groupBy({
          by: ['operationalStatus'],
          where: { tenantId: auth.context.tenantId, processKind: { not: 'quick_lookup' } },
          _count: { _all: true },
        }),
        findLiveBatchFilings(tx, auth.context.tenantId),
      ]),
    );

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? (pageRows[pageRows.length - 1]?.id ?? null) : null;
    const counts: Record<string, number> = {
      needs_input: 0,
      processing: 0,
      in_review: 0,
      approved: 0,
      archived: 0,
    };
    for (const g of grouped) counts[g.operationalStatus] = g._count._all;

    const mapped = pageRows.map((row) => mapSessionRowToWorkspaceThread(row, false));

    return Response.json({
      threads: attachLiveFilingsToThreads(mapped, pageRows, liveFilings),
      nextCursor,
      counts,
    });
  }

  const [sessions, liveFilings] = await tenantDb.$tenantTransaction(async (tx) =>
    Promise.all([
      tx.classificationSession.findMany({
        where: { tenantId: auth.context.tenantId },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
        orderBy: { updatedAt: 'desc' },
        take: DEFAULT_FULL_TAKE,
      }),
      findLiveBatchFilings(tx, auth.context.tenantId),
    ]),
  );

  const mapped = sessions.map((s) => mapSessionRowToWorkspaceThread(s, true));
  return Response.json({
    threads: attachLiveFilingsToThreads(mapped, sessions, liveFilings),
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

  const parsed = ThreadPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: 'Validation failed', issues: parsed.error.issues }, { status: 400 });
  }

  const thread = parsed.data;
  const tenantId = auth.context.tenantId;
  const existing = await db.forTenant(tenantId).classificationSession.findFirst({
    where: { id: thread.id, tenantId },
    select: { tenantId: true, processKind: true, clientRef: true, description: true },
  });
  if (existing && existing.tenantId && existing.tenantId !== tenantId) {
    return Response.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const { triage } = await upsertWorkspaceThread({
      tenantId,
      userId: auth.context.userId,
      thread,
      existing,
    });
    return Response.json({ ok: true, id: thread.id, ...(triage ? { triage } : {}) });
  } catch (err: unknown) {
    if (isPrismaUniqueConstraintError(err)) {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
    throw err;
  }
}

export async function DELETE(request: Request): Promise<Response> {
  const auth = await resolveCloudTenantContext();
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const id = new URL(request.url).searchParams.get('id')?.trim();
  if (!id) return Response.json({ error: 'Missing id parameter' }, { status: 400 });

  await db.forTenant(auth.context.tenantId).classificationSession.deleteMany({
    where: { id, tenantId: auth.context.tenantId },
  });
  return Response.json({ ok: true });
}
