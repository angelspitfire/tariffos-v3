import { defineTool, type ToolContext } from 'eve/tools';
import { z } from 'zod';
import type {
  A2UIEnvelope,
  ClassificationLinePayload,
  StreamProgressEvent,
  StreamProgressStage,
} from '@tariffos/shared-types';
import { createAsyncProgressQueue } from '../lib/progress-queue';
import { resolveToolTenantId, type MinimalSessionAuth } from '../lib/tenant-auth';

export { resolveToolTenantId };

const IncotermSchema = z.enum(['EXW', 'FOB', 'CFR', 'CIF', 'DDP']);

const WARM_STAGE_LABELS: Partial<Record<StreamProgressStage, string>> = {
  pre_gate: 'Revisando cumplimiento inicial…',
  sku_lookup: 'Buscando en tus precedentes SKU…',
  hybrid_retrieval: 'Consultando el Arancel Oficial…',
  rgi_reasoning: 'Analizando reglas RGI 1→6…',
  verifying_tariff: 'Verificando código y recaudos oficiales…',
};

export const ClassifyItemInputSchema = z.object({
  countryCode: z.string().default('VE'),
  lineId: z.string().default('interactive-1'),
  sku: z.string().optional(),
  description: z.string().min(2),
  originCountry: z.string().trim().default(''),
  cifValue: z.number().nonnegative().default(0),
  incoterm: IncotermSchema.default('FOB'),
  deepMode: z.boolean().default(false),
});

export type ClassifyItemInput = z.infer<typeof ClassifyItemInputSchema>;

export interface ClassifyItemOutput {
  kind?: 'envelope';
  phase: string;
  line: ClassificationLinePayload | null;
  envelope: A2UIEnvelope | null;
}

export function formatProgressPhase(event: StreamProgressEvent): string {
  return WARM_STAGE_LABELS[event.stage] ?? event.label;
}

export async function* executeClassifyItem(
  input: ClassifyItemInput,
  options?: { auth?: MinimalSessionAuth },
): AsyncGenerator<ClassifyItemOutput, void, unknown> {
  yield { phase: 'Validando descripción inicial…', line: null, envelope: null };

  const [
    { classifyInvoiceBatch, mapPayloadToA2UIEnvelope },
    { isCloudModeEnabled },
  ] = await Promise.all([
    import('@tariffos/agent'),
    import('../../apps/web/src/lib/runtime-config'),
  ]);
  const tenantId = await resolveToolTenantId(options?.auth);
  const item = {
    lineId: input.lineId,
    sku: input.sku,
    description: input.description,
    originCountry: input.originCountry,
    cifValue: input.cifValue,
  };

  const hasDatabase = Boolean(process.env.DATABASE_URL?.trim());
  const queue = createAsyncProgressQueue<ClassifyItemOutput>();
  const pushProgress = (event: StreamProgressEvent) => {
    queue.push({ phase: formatProgressPhase(event), line: null, envelope: null });
  };

  let resolvedLine: ClassificationLinePayload | null = null;
  void (async () => {
    try {
      if (isCloudModeEnabled() && tenantId !== 'eve-local-dev') {
        const { runAuthorizedClassificationLine } = await import(
          '../../apps/web/src/lib/agent/authorized-classify'
        );
        const authorized = await runAuthorizedClassificationLine({
          tenantId,
          userId: options?.auth?.current?.principalId,
          countryCode: input.countryCode,
          item,
          queryForAudit: input.description,
          deepMode: input.deepMode,
          onProgress: pushProgress,
        });
        resolvedLine = authorized.line;
      } else if (hasDatabase) {
        const [
          { createPrismaPipelinePorts },
          { getActiveLlmRuntimeConfig, toRgiLlmRuntimeOverride },
        ] = await Promise.all([
          import('../../apps/web/src/lib/agent/prisma-ports'),
          import('../../apps/web/src/lib/admin/llm-settings'),
        ]);
        const runtimeLlm = await getActiveLlmRuntimeConfig();
        const ports = createPrismaPipelinePorts(toRgiLlmRuntimeOverride(runtimeLlm));
        const result = await classifyInvoiceBatch([item], ports, {
          tenantId,
          countryCode: input.countryCode,
          deepMode: input.deepMode,
          onProgress: pushProgress,
        });
        resolvedLine = result.lines[0] ?? null;
      } else {
        const { classifyItemOffline } = await import('../../apps/web/src/lib/agent/offline-classifier');
        pushProgress({ stage: 'rgi_reasoning', label: 'Analizando reglas RGI 1→6…', progressPct: 70 });
        resolvedLine = classifyItemOffline(item);
      }
      queue.close();
    } catch (err: unknown) {
      queue.fail(err);
    }
  })();

  for await (const snap of queue) {
    yield snap;
  }

  if (!resolvedLine) {
    yield { phase: 'Sin dictamen disponible', line: null, envelope: null };
    return;
  }

  const envelope = mapPayloadToA2UIEnvelope(resolvedLine, {
    jurisdictionName:
      input.countryCode === 'VE' ? 'Venezuela (SENIAT — Decreto 4.944)' : input.countryCode,
    incoterm: input.incoterm,
    includeCalculator: input.cifValue > 0,
    reasoningDepth: input.deepMode ? 'deep' : 'standard',
  });
  yield { kind: 'envelope', phase: 'Clasificación completada', line: resolvedLine, envelope };
}

export default defineTool({
  description:
    'Run the full TariffOS classification pipeline (Compliance Pre-Gate, Tier 0 SKU cache, RGI 1-6 reasoning, official DB verification, deterministic duties, and A2UIEnvelope) with live stage-by-stage progress.',
  inputSchema: ClassifyItemInputSchema,
  async *execute(
    input: ClassifyItemInput,
    ctx: ToolContext,
  ): AsyncGenerator<ClassifyItemOutput, void, unknown> {
    yield* executeClassifyItem(input, { auth: ctx.session.auth });
  },
  label: {
    start: ({ description }) => `Clasificando: ${description.slice(0, 40)}…`,
    delta: (_input, partial) => partial.phase,
    complete: (_input, output) =>
      output?.line?.hsCode
        ? `Clasificación lista (${output.line.hsCode})`
        : 'Clasificación completada',
  },
  toModelOutput(output) {
    if (!output?.line || !output.envelope) {
      return { type: 'error-text', value: 'No se pudo generar un dictamen para esta mercancía.' };
    }
    const verdict = output.envelope.inlineComponents.find((c) => c.type === 'verdict');
    const dossier = output.envelope.canvasComponents.find((c) => c.type === 'dossier');
    return {
      type: 'json',
      value: {
        status: output.envelope.classificationStatus,
        hsCode: verdict?.hsCode ?? output.line.hsCode,
        verifiedAgainstDb: output.line.verifiedAgainstDb,
        description: verdict?.description ?? output.line.officialDescription,
        confidencePct: output.line.confidencePct,
        confidenceLabel: verdict?.confidenceLabel ?? output.line.confidenceLevel,
        adValoremPercent: verdict?.adValoremPercent,
        vatPercent: verdict?.vatPercent,
        legalRegimeCode: verdict?.legalRegimeCode,
        permits: dossier?.permits ?? [],
        unresolvedCount: dossier?.unresolved?.length ?? 0,
        reviewStatus: dossier?.reviewStatus,
      },
    };
  },
});
