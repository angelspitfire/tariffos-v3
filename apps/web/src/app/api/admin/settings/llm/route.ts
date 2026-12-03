import { UpdateLlmSettingsBodySchema } from '@tariffos/shared-types';
import { parseJsonBody, requireAdmin } from '@/lib/admin/http-helpers';
import {
  getAdminLlmSettingsPayload,
  resetLlmRuntimeConfig,
  saveLlmRuntimeConfig,
} from '@/lib/admin/llm-settings';
import { getAdminStore } from '@/lib/admin/store';

export async function GET(): Promise<Response> {
  const guard = await requireAdmin('settings:manage');
  if (!guard.ok) return guard.response;

  const payload = await getAdminLlmSettingsPayload();
  return Response.json(payload, { status: 200 });
}

export async function PUT(request: Request): Promise<Response> {
  const guard = await requireAdmin('settings:manage');
  if (!guard.ok) return guard.response;

  const rawBody = await parseJsonBody(request);
  const parsed = UpdateLlmSettingsBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: 'Validation failed', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const input = parsed.data;
    const change = input.reset
      ? await resetLlmRuntimeConfig()
      : await saveLlmRuntimeConfig({
          provider: input.provider,
          model: input.model,
          deepModel: input.deepModel,
          baseUrl: input.baseUrl,
          maxRpm: input.maxRpm,
        });

    await getAdminStore().recordAuditEvent({
      actor: guard.context,
      action: 'settings.llm_updated',
      targetType: 'system_setting',
      targetId: 'ai.runtime_config',
      reason:
        input.reason?.trim() ||
        (input.reset
          ? 'Restablecimiento de modelo LLM a variables de entorno'
          : `Modelo activo cambiado a ${change.after.provider}/${change.after.model}`),
      beforeState: change.before,
      afterState: change.after,
    });

    const payload = await getAdminLlmSettingsPayload();
    return Response.json({ ok: true, ...payload }, { status: 200 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'No se pudo actualizar la configuración LLM' },
      { status: 400 },
    );
  }
}
