import { createOpenAI } from '@ai-sdk/openai';
import {
  canRunLiveLlmForProvider,
  resolveApiKeyForProvider,
  resolveBaseUrlForProvider,
} from '@tariffos/agent/llm-config';
import type { EveRuntimeModelOverride } from '@tariffos/runtime';
import type { AdminLlmProvider } from '@tariffos/shared-types';
import type { EveLanguageModel } from 'eve/models';
import { anthropic } from 'eve/models/anthropic';
import { openai } from 'eve/models/openai';

export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5';
export const DEFAULT_OPENAI_MODEL = 'gpt-4.1';
const DEFAULT_GATEWAY_MODEL = 'anthropic/claude-sonnet-5';
export const DEFAULT_NEMOTRON_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
export const DEFAULT_OPENROUTER_NEMOTRON_MODEL = 'nvidia/nemotron-3.5-super-vl';
export const DEFAULT_GOOGLE_MODEL = 'gemini-2.5-flash';
export const DEFAULT_COMPAT_MODEL = 'gpt-4o-mini';

export type { EveRuntimeModelOverride };

let invalidateRuntimeCache: (() => void) | null = null;

/** Clears the shared runtime LLM override cache (intended for deterministic tests). */
export function resetSystemLlmOverrideCacheForTests(): void {
  invalidateRuntimeCache?.();
}

export type EveProviderName =
  | 'anthropic'
  | 'openai'
  | 'gateway'
  | 'openrouter'
  | 'nvidia'
  | 'google'
  | 'openai-compatible';

export interface ParsedEveModelSpec {
  provider: EveProviderName;
  modelId: string;
}

const DEFAULT_MODEL_BY_PROVIDER: Record<EveProviderName, string> = {
  anthropic: DEFAULT_ANTHROPIC_MODEL,
  openai: DEFAULT_OPENAI_MODEL,
  gateway: DEFAULT_GATEWAY_MODEL,
  openrouter: DEFAULT_OPENROUTER_NEMOTRON_MODEL,
  nvidia: DEFAULT_NEMOTRON_MODEL,
  google: DEFAULT_GOOGLE_MODEL,
  'openai-compatible': DEFAULT_COMPAT_MODEL,
};

const SUPPORTED_PROVIDERS = Object.keys(DEFAULT_MODEL_BY_PROVIDER) as EveProviderName[];

function isEveProvider(value: string): value is EveProviderName {
  return value in DEFAULT_MODEL_BY_PROVIDER;
}

function hasProviderCredential(provider: AdminLlmProvider, baseUrl?: string | null): boolean {
  return canRunLiveLlmForProvider(provider, baseUrl ?? undefined);
}

function safeResolveBaseUrl(providerName: AdminLlmProvider, baseUrlOverride?: string | null): string {
  try {
    return resolveBaseUrlForProvider(providerName, baseUrlOverride ?? undefined);
  } catch {
    return '';
  }
}

function buildCompatChatModel(
  providerName: AdminLlmProvider,
  modelId: string,
  baseUrlOverride?: string | null,
): EveLanguageModel {
  const provider = createOpenAI({
    name: providerName,
    baseURL: safeResolveBaseUrl(providerName, baseUrlOverride),
    apiKey: resolveApiKeyForProvider(providerName) ?? '',
  });
  return provider.chat(modelId);
}

/**
 * Parse an EVE_MODEL environment specification into provider + model ID.
 * Supports:
 * - "anthropic:claude-sonnet-4" / "openai:gpt-4.1" / "gateway:anthropic/claude-sonnet-4"
 * - "openrouter:..." / "nvidia:..." / "google:gemini-2.5-flash" / "openai-compatible:..."
 * - "anthropic/claude-sonnet-4" (Vercel AI Gateway slash format)
 * - bare model name (defaults to Anthropic)
 */
export function parseEveModelSpec(raw: string | undefined = process.env.EVE_MODEL): ParsedEveModelSpec {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return { provider: 'anthropic', modelId: DEFAULT_ANTHROPIC_MODEL };
  }

  const colonIndex = trimmed.indexOf(':');
  if (colonIndex !== -1) {
    const prefix = trimmed.slice(0, colonIndex).trim().toLowerCase();
    const modelPart = trimmed.slice(colonIndex + 1).trim();

    if (isEveProvider(prefix)) {
      return { provider: prefix, modelId: modelPart || DEFAULT_MODEL_BY_PROVIDER[prefix] };
    }

    throw new Error(
      `Unsupported EVE_MODEL provider "${prefix}". Supported providers: ${SUPPORTED_PROVIDERS.join(', ')}.`,
    );
  }

  if (trimmed.includes('/')) {
    return { provider: 'gateway', modelId: trimmed };
  }

  return { provider: 'anthropic', modelId: trimmed };
}

/**
 * Resolve the active Eve language model from EVE_MODEL so swapping providers
 * or models requires only changing an environment variable.
 */
export function resolveEveModel(
  raw: string | undefined = process.env.EVE_MODEL,
): EveLanguageModel | string {
  const spec = parseEveModelSpec(raw);
  if (spec.provider === 'openai') {
    return openai(spec.modelId);
  }
  if (spec.provider === 'gateway') {
    return spec.modelId;
  }
  if (
    spec.provider === 'openrouter' ||
    spec.provider === 'nvidia' ||
    spec.provider === 'google' ||
    spec.provider === 'openai-compatible'
  ) {
    return buildCompatChatModel(spec.provider, spec.modelId);
  }
  return anthropic(spec.modelId);
}

/**
 * Lazily reads the admin-configured runtime LLM override from `@tariffos/runtime`
 * so `eve build` module evaluation avoids pulling heavy runtime packages at top level.
 */
export async function readSystemLlmRuntimeOverride(): Promise<EveRuntimeModelOverride | null> {
  const runtime = await import('@tariffos/runtime');
  invalidateRuntimeCache = runtime.invalidateLlmRuntimeConfigCache;
  return runtime.readSystemLlmRuntimeOverride();
}

/**
 * Resolve Eve's active language model honoring an admin DB override when its
 * server credentials are configured, falling back seamlessly to `EVE_MODEL`.
 */
export function resolveEveModelFromOverride(
  override: EveRuntimeModelOverride | null,
  fallbackRaw: string | undefined = process.env.EVE_MODEL,
): EveLanguageModel | string {
  if (override && hasProviderCredential(override.provider, override.baseUrl)) {
    return buildCompatChatModel(override.provider, override.model, override.baseUrl);
  }
  return resolveEveModel(fallbackRaw);
}
