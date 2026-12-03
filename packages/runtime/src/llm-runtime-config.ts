import {
  canRunLiveLlm,
  canRunLiveLlmForProvider,
  resolveMaxRpm,
  resolveProvider,
  rgiModel,
  type RgiLlmRuntimeOverride,
} from '@tariffos/agent';
import { prisma } from '@tariffos/database';
import {
  LlmRuntimeConfigSchema,
  type AdminLlmProvider,
  type LlmRuntimeConfig,
} from '@tariffos/shared-types';
import {
  LLM_RUNTIME_SETTING_KEY,
  LLM_SETTINGS_CACHE_TTL_MS,
  PROVIDER_ENV_HINTS,
} from './llm-catalog.js';
import { isCloudModeEnabled } from './runtime-env.js';

export interface ActiveLlmRuntimeConfig extends LlmRuntimeConfig {
  source: 'database' | 'env';
  canRunLive: boolean;
  updatedAt: string | null;
}

export interface EveRuntimeModelOverride {
  provider: AdminLlmProvider;
  model: string;
  baseUrl: string | null;
}

/** Converts an active DB-backed LLM runtime config into an agent pipeline override. */
export function toRgiLlmRuntimeOverride(
  config: ActiveLlmRuntimeConfig | null | undefined,
): RgiLlmRuntimeOverride | undefined {
  if (!config || config.source !== 'database') return undefined;
  return {
    provider: config.provider,
    model: config.model,
    deepModel: config.deepModel,
    baseUrl: config.baseUrl,
  };
}

interface DbCacheSlot {
  expiresAt: number;
  override: { config: LlmRuntimeConfig; updatedAt: string } | null;
}

let dbCacheSlot: DbCacheSlot | null = null;
let offlineOverride: { config: LlmRuntimeConfig; updatedAt: string } | null = null;

/** Clears the single shared LLM runtime override cache (used by both Next.js and Eve). */
export function invalidateLlmRuntimeConfigCache(): void {
  dbCacheSlot = null;
}

export function getEnvLlmDefaults(): LlmRuntimeConfig {
  let provider: AdminLlmProvider = 'openai-compatible';
  try {
    provider = resolveProvider();
  } catch {
    provider = 'openai-compatible';
  }
  const maxRpm = resolveMaxRpm();
  return {
    provider,
    model: rgiModel(false),
    deepModel: rgiModel(true),
    ...(maxRpm > 0 ? { maxRpm } : {}),
  };
}

function buildActiveFromConfig(
  config: LlmRuntimeConfig,
  source: 'database' | 'env',
  updatedAt: string | null,
): ActiveLlmRuntimeConfig {
  return {
    ...config,
    source,
    updatedAt,
    canRunLive:
      source === 'env'
        ? canRunLiveLlm()
        : canRunLiveLlmForProvider(config.provider, config.baseUrl),
  };
}

async function readPersistedOverride(
  isCloudFn: () => boolean = isCloudModeEnabled,
): Promise<{ config: LlmRuntimeConfig; updatedAt: string } | null> {
  if (!isCloudFn()) return offlineOverride;
  if (dbCacheSlot && Date.now() < dbCacheSlot.expiresAt) return dbCacheSlot.override;

  let override: { config: LlmRuntimeConfig; updatedAt: string } | null = null;
  try {
    const row = prisma.systemSetting?.findUnique
      ? await prisma.systemSetting.findUnique({ where: { key: LLM_RUNTIME_SETTING_KEY } })
      : null;
    if (row?.value) {
      const parsed = LlmRuntimeConfigSchema.safeParse(JSON.parse(row.value));
      if (parsed.success) {
        const updatedAt =
          row.updatedAt instanceof Date ? row.updatedAt.toISOString() : new Date().toISOString();
        override = { config: parsed.data, updatedAt };
      }
    }
  } catch {
    // Fall back silently to env defaults so a DB hiccup never blocks classification.
  }

  dbCacheSlot = { expiresAt: Date.now() + LLM_SETTINGS_CACHE_TTL_MS, override };
  return override;
}

export async function getActiveLlmRuntimeConfig(
  isCloudFn: () => boolean = isCloudModeEnabled,
): Promise<ActiveLlmRuntimeConfig> {
  const persisted = await readPersistedOverride(isCloudFn);
  if (
    persisted &&
    (!isCloudFn() || canRunLiveLlmForProvider(persisted.config.provider, persisted.config.baseUrl))
  ) {
    return buildActiveFromConfig(persisted.config, 'database', persisted.updatedAt);
  }
  return buildActiveFromConfig(getEnvLlmDefaults(), 'env', null);
}

/**
 * Reads the active admin DB override for Eve from the shared runtime cache.
 * Returns null when unset, in offline mode without override, or lacking DB connection.
 */
export async function readSystemLlmRuntimeOverride(): Promise<EveRuntimeModelOverride | null> {
  if (!process.env.DATABASE_URL?.trim()) return null;
  const persisted = await readPersistedOverride(() => true);
  if (!persisted) return null;
  return {
    provider: persisted.config.provider,
    model: persisted.config.model,
    baseUrl: persisted.config.baseUrl ?? null,
  };
}

export async function saveLlmRuntimeConfig(
  input: LlmRuntimeConfig,
  isCloudFn: () => boolean = isCloudModeEnabled,
) {
  const validated = LlmRuntimeConfigSchema.parse(input);
  const cloudMode = isCloudFn();
  if (cloudMode && !canRunLiveLlmForProvider(validated.provider, validated.baseUrl)) {
    throw new Error(
      `El proveedor "${validated.provider}" no tiene credencial configurada (${PROVIDER_ENV_HINTS[validated.provider]}) en el servidor.`,
    );
  }

  invalidateLlmRuntimeConfigCache();
  const before = await getActiveLlmRuntimeConfig(isCloudFn);
  const nowIso = new Date().toISOString();

  if (!cloudMode) {
    offlineOverride = { config: validated, updatedAt: nowIso };
    invalidateLlmRuntimeConfigCache();
    return { before, after: buildActiveFromConfig(validated, 'database', nowIso) };
  }

  const saved = await prisma.systemSetting.upsert({
    where: { key: LLM_RUNTIME_SETTING_KEY },
    update: { value: JSON.stringify(validated), type: 'json' },
    create: {
      key: LLM_RUNTIME_SETTING_KEY,
      value: JSON.stringify(validated),
      type: 'json',
      description: 'Runtime LLM provider and model override for RGI classification',
    },
  });

  invalidateLlmRuntimeConfigCache();
  return {
    before,
    after: buildActiveFromConfig(validated, 'database', saved.updatedAt.toISOString()),
  };
}

export async function resetLlmRuntimeConfig(isCloudFn: () => boolean = isCloudModeEnabled) {
  invalidateLlmRuntimeConfigCache();
  const before = await getActiveLlmRuntimeConfig(isCloudFn);
  if (!isCloudFn()) {
    offlineOverride = null;
  } else {
    await prisma.systemSetting.deleteMany({ where: { key: LLM_RUNTIME_SETTING_KEY } });
  }
  invalidateLlmRuntimeConfigCache();
  const after = buildActiveFromConfig(getEnvLlmDefaults(), 'env', null);
  return { before, after };
}
