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
  originCountry: z.string().trim().default('').describe('Country of origin if stated in the invoice/document or prompt'),
  fobValue: z.number().nonnegative().optional().describe('FOB/invoice amount if stated in the document or prompt'),
  cifValue: z.number().nonnegative().default(0).describe('CIF or customs value in USD if stated (used to generate tax calculation & valuation)'),
  incoterm: IncotermSchema.default('FOB').describe('Incoterm from document or prompt (FOB, CIF, CFR, EXW, etc.)'),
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
    import('@tariffos/runtime'),
  ]);
  const tenantId = await resolveToolTenantId(options?.auth);
  const resolvedValue = input.cifValue > 0 ? input.cifValue : (input.fobValue ?? 0);
  const item = {
    lineId: input.lineId,
    sku: input.sku,
    description: input.description,
    originCountry: input.originCountry,
    cifValue: resolvedValue,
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
        const { runAuthorizedClassificationLine } = await import('@tariffos/runtime');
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
        const {
          createPrismaPipelinePorts,
          getActiveLlmRuntimeConfig,
          toRgiLlmRuntimeOverride,
        } = await import('@tariffos/runtime');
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
        const { classifyItemOffline } = await import('@tariffos/runtime');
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
    includeCalculator: resolvedValue > 0,
    reasoningDepth: input.deepMode ? 'deep' : 'standard',
  });
  yield { kind: 'envelope', phase: 'Clasificación completada', line: resolvedLine, envelope };
}

export default defineTool({
  description:
    'PHASE 2 ONLY: Run the full Haforis classification pipeline (Compliance Pre-Gate, Tier 0 SKU cache, RGI 1-6 reasoning, official DB verification, deterministic duties, and A2UIEnvelope). PRECONDITION: Only call this AFTER decisive merceological attributes (material/composition, function/use, capacity/specs, presentation) are known from the user, attached spec sheet, or web_search. If critical attributes are missing, call request_technical_clarification FIRST and do NOT call classify_item in the same turn. When an invoice or quote provides economic values, ALWAYS extract and pass cifValue/fobValue, incoterm, and originCountry so the tax calculator & valuation artifact is generated.',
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
        confidencePct: output.line.confidencePct,
        unresolvedCount: dossier?.unresolved?.length ?? 0,
        hasPendingClarifications: (dossier?.unresolved?.length ?? 0) > 0,
        uiCardShown: true,
      },
    };
  },
});
