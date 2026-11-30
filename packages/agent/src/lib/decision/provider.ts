import { openrouterDecisionProvider } from './openrouter-adapter.js';
import { typesafeProvider } from './typesafe-adapter.js';

export interface ComplianceChoicePrompt {
  state: Record<string, string | number | boolean | null>;
  prompt: string;
  categories: Record<string, string>;
}

export interface ComplianceChoiceAnswer {
  choice: string;
  confidence: number;
}

export interface DecisionProvider {
  readonly name: string;
  readonly classifyChoice: (input: ComplianceChoicePrompt) => Promise<ComplianceChoiceAnswer>;
}

export type DecisionProviderMode = 'auto' | 'openrouter' | 'typesafe';

function resolvePreferredMode(override?: DecisionProviderMode): DecisionProviderMode {
  if (override === 'openrouter' || override === 'typesafe') return override;
  const envMode = process.env.DECISION_PROVIDER?.trim().toLowerCase();
  if (envMode === 'typesafe') return 'typesafe';
  if (envMode === 'openrouter') return 'openrouter';
  return 'auto';
}

/** Returns true when either OpenRouter Jev or TypeSafe Jev has credentials for the active mode. */
export function hasConfiguredDecisionProvider(override?: DecisionProviderMode): boolean {
  const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const hasTypesafe = Boolean(process.env.TYPESAFE_API_KEY?.trim());
  const mode = resolvePreferredMode(override);
  if (mode === 'typesafe') return hasTypesafe;
  if (mode === 'openrouter') return hasOpenRouter;
  return hasOpenRouter || hasTypesafe;
}

/** Default hosted System One decision provider (OpenRouter Jev by default, or TypeSafe when configured). */
export function defaultProvider(override?: DecisionProviderMode): DecisionProvider {
  const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const hasTypesafe = Boolean(process.env.TYPESAFE_API_KEY?.trim());
  const mode = resolvePreferredMode(override);
  if (mode === 'typesafe' && hasTypesafe) return typesafeProvider();
  if (mode === 'openrouter' && hasOpenRouter) return openrouterDecisionProvider();
  if (mode === 'typesafe') return typesafeProvider();
  if (hasOpenRouter) return openrouterDecisionProvider();
  return typesafeProvider();
}
