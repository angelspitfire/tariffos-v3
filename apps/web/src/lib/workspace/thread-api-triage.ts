import { extractThreadTriageSignals, type ThreadTriageInput } from '@tariffos/agent/client';
import type {
  OperationalStatus,
  ProcessItemProgress,
  ProcessKind,
  ThreadTriageDecision,
} from '@tariffos/shared-types';

export function buildTriageInputFromRawMessages(
  messages: ReadonlyArray<Record<string, unknown>>,
  previousProcessKind?: ProcessKind,
): {
  triageInput: ThreadTriageInput;
  primaryHsCode: string | null;
  itemProgress: ProcessItemProgress | null;
} {
  return extractThreadTriageSignals(messages, previousProcessKind);
}

export function resolveEffectiveOperationalStatus(
  explicitStatus: OperationalStatus | undefined,
  triage: ThreadTriageDecision | null,
  archived: boolean,
): OperationalStatus {
  if (archived) return 'archived';
  if (explicitStatus) return explicitStatus;
  return triage?.operationalStatus ?? 'processing';
}
