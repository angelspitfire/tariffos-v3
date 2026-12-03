import { z } from 'zod';
import {
  SUPPORTED_LIVE_COUNTRIES,
  isSupportedLiveCountry,
  mapBatchToA2UIEnvelope,
} from '@tariffos/agent';
import {
  checkTenantQuota,
  classifyRequestOffline,
  formatQuotaErrorResponse,
  getActiveLlmRuntimeConfig,
} from '@tariffos/runtime';
import { resolveCloudTenantContext } from '@/lib/agent/cloud-session';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { runWebAuthorizedClassificationLine } from '@/lib/web-runtime';

const ReclassifyItemRequestSchema = z.object({
  description: z.string().trim().min(2),
  countryCode: z.string().trim().min(2).default('VE'),
  sku: z.string().trim().optional(),
  originCountry: z.string().trim().optional(),
  answers: z.record(z.string(), z.string()).default({}),
});

function enrichDescriptionWithAnswers(
  description: string,
  answers: Record<string, string>,
): string {
  const details = Object.entries(answers)
    .map(([k, v]) => [k.replace(/[_-]+/g, ' ').trim(), v.trim()] as const)
    .filter(([, v]) => v.length > 0)
    .map(([k, v]) => `${k}: ${v}`);
  return details.length > 0 ? `${description} (${details.join('; ')})` : description;
}

export async function POST(request: Request): Promise<Response> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = ReclassifyItemRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Validation failed', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const input = parsed.data;
  const cloudMode = isCloudModeEnabled();
  let tenantId = 'offline-tenant';
  let userId: string | undefined;
  let isSuperAdmin = false;

  if (cloudMode) {
    const auth = await resolveCloudTenantContext();
    if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
    tenantId = auth.context.tenantId;
    userId = auth.context.userId;
    isSuperAdmin = Boolean(auth.context.isSuperAdmin);

    const quota = await checkTenantQuota(
      tenantId,
      isSuperAdmin ? { isSuperAdmin: true } : undefined,
    );
    if (!quota.allowed) {
      const formatted = formatQuotaErrorResponse(quota.reason);
      return Response.json(
        { error: formatted.error, reason: formatted.reason },
        { status: formatted.status },
      );
    }

    if (!isSupportedLiveCountry(input.countryCode)) {
      return Response.json(
        {
          error: `La jurisdicción ${input.countryCode} aún no tiene arancel cargado en modo Cloud. Disponible actualmente: ${SUPPORTED_LIVE_COUNTRIES.join(', ')}.`,
        },
        { status: 422 },
      );
    }
  }

  const enrichedDescription = enrichDescriptionWithAnswers(input.description, input.answers);
  const runtimeLlm = cloudMode ? await getActiveLlmRuntimeConfig() : null;
  const canRunLive =
    cloudMode && Boolean(process.env.DATABASE_URL) && Boolean(runtimeLlm?.canRunLive);

  const line = canRunLive
    ? (
        await runWebAuthorizedClassificationLine({
          tenantId,
          userId,
          isSuperAdmin,
          countryCode: input.countryCode,
          queryForAudit: enrichedDescription,
          item: {
            lineId: 'reclassify-1',
            sku: input.sku,
            description: enrichedDescription,
            originCountry: input.originCountry ?? '',
            cifValue: 0,
            quantity: 1,
          },
        })
      ).line
    : classifyRequestOffline({
        query: enrichedDescription,
        sku: input.sku,
        originCountry: input.originCountry ?? '',
        cifValue: 0,
      });

  const envelope = mapBatchToA2UIEnvelope(
    {
      lines: [line],
      stats: {
        totalLines: 1,
        uniqueItems: 1,
        blockedByPreGate: line.tierUsed === 'pre_gate_blocked' ? 1 : 0,
        pendingMerceology: line.tierUsed === 'pending_merceology' ? 1 : 0,
        tier0Hits: line.tierUsed === 'tier0_sku' ? 1 : 0,
        tier1Hits: line.tierUsed === 'tier1_fast' ? 1 : 0,
        tier2Hits: line.tierUsed === 'tier2_rgi' ? 1 : 0,
        webGroundingUsed: 0,
      },
    },
    { id: 'reclassify-batch', title: 'Re-clasificación' },
  );

  const batchComp = envelope.canvasComponents.find((c) => c.type === 'batch_manifest');
  const mappedItem = batchComp?.items[0];
  if (!mappedItem) {
    return Response.json({ error: 'No se pudo proyectar el ítem re-clasificado.' }, { status: 500 });
  }

  return Response.json({
    hsCode: mappedItem.hsCode,
    adValoremPercent: mappedItem.adValoremPercent,
    vatPercent: mappedItem.vatPercent,
    legalRegime: mappedItem.legalRegime,
    confidenceLevel: mappedItem.confidenceLevel,
    confidencePct: mappedItem.confidencePct,
    confidenceReason: mappedItem.confidenceReason,
    candidates: mappedItem.candidates,
    clarifyingQuestions: mappedItem.clarifyingQuestions,
    status: mappedItem.status,
  });
}
