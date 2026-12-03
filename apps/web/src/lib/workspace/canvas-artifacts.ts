import type {
  A2UIBatchManifestComponent,
  A2UICalculatorComponent,
  A2UICanvasComponent,
  A2UIDossierComponent,
  CanvasTabType,
} from '@tariffos/shared-types';
import type { PendingCanvasArtifact } from './canvas-streaming';
import type { WorkspaceMessage } from './types';

export type CanvasArtifactKind =
  | 'dossier'
  | 'calculator'
  | 'rgi_comparator'
  | 'batch_manifest'
  | 'hierarchy'
  | 'regulatory_diff';

export interface CanvasArtifactItem {
  key: string;
  messageId: string;
  kind: CanvasArtifactKind;
  kindLabel: string;
  code: string;
  title: string;
  createdAt: string;
  versionNumber: number;
  isPrimary: boolean;
  emittedDirectly: boolean;
  sealed?: boolean;
  pending?: boolean;
  phaseLabel?: string;
  progressPct?: number;
}

const KIND_LABELS: Record<CanvasArtifactKind, string> = {
  dossier: 'Dictamen',
  calculator: 'Tributos CIF',
  rgi_comparator: 'RGI y Comparador',
  batch_manifest: 'Lote',
  hierarchy: 'Árbol SA',
  regulatory_diff: 'Normativa',
};

export function mapCanvasTabToArtifactKind(tab: CanvasTabType): CanvasArtifactKind {
  return tab === 'comparison' ? 'rgi_comparator' : tab;
}

function addArtifact(
  list: CanvasArtifactItem[],
  seen: Set<string>,
  item: Omit<CanvasArtifactItem, 'kindLabel'>,
): void {
  if (seen.has(item.key)) return;
  seen.add(item.key);
  list.push({ ...item, kindLabel: KIND_LABELS[item.kind] });
}

function collectMessageArtifacts(
  msg: WorkspaceMessage,
  versionNumber: number,
  list: CanvasArtifactItem[],
  seen: Set<string>,
): void {
  const canvas = msg.envelope?.canvasComponents ?? [];
  const batch = canvas.find((c): c is A2UIBatchManifestComponent => c.type === 'batch_manifest');
  const dossier = canvas.find((c): c is A2UIDossierComponent => c.type === 'dossier');
  const calc = canvas.find((c): c is A2UICalculatorComponent => c.type === 'calculator');
  const hasBatch = Boolean(batch);
  const hasDossier = Boolean(dossier);
  const hasCalc = Boolean(calc);

  for (const comp of canvas) {
    if (comp.type === 'batch_manifest') {
      addArtifact(list, seen, {
        key: `${msg.id}:batch_manifest`, messageId: msg.id, kind: 'batch_manifest',
        code: `Lote (${comp.items.length})`, title: comp.title || 'Manifiesto de lote',
        createdAt: msg.createdAt, versionNumber, isPrimary: true, emittedDirectly: true,
      });
    } else if (comp.type === 'dossier') {
      addArtifact(list, seen, {
        key: `${msg.id}:dossier`, messageId: msg.id, kind: 'dossier',
        code: comp.hsCode, title: comp.officialDescription || comp.title,
        createdAt: msg.createdAt, versionNumber, isPrimary: !hasBatch, emittedDirectly: true,
        sealed: comp.reviewStatus === 'approved',
      });
    } else if (comp.type === 'calculator') {
      addArtifact(list, seen, {
        key: `${msg.id}:calculator`, messageId: msg.id, kind: 'calculator',
        code: comp.hsCode, title: comp.title,
        createdAt: msg.createdAt, versionNumber, isPrimary: !hasBatch && !hasDossier, emittedDirectly: true,
      });
    } else if (comp.type === 'comparison') {
      addArtifact(list, seen, {
        key: `${msg.id}:rgi_comparator`, messageId: msg.id, kind: 'rgi_comparator',
        code: dossier?.hsCode ?? 'Comparador', title: comp.title,
        createdAt: msg.createdAt, versionNumber, isPrimary: !hasBatch && !hasDossier && !hasCalc, emittedDirectly: true,
      });
    } else if (comp.type === 'hierarchy') {
      addArtifact(list, seen, {
        key: `${msg.id}:hierarchy`, messageId: msg.id, kind: 'hierarchy',
        code: comp.selectedCode, title: comp.title,
        createdAt: msg.createdAt, versionNumber, isPrimary: !hasBatch && !hasDossier && !hasCalc, emittedDirectly: true,
      });
    }
  }

  if (!dossier) return;
  const derived: ReadonlyArray<{ kind: CanvasArtifactKind; title: string }> = [
    { kind: 'calculator', title: `Liquidación CIF · ${dossier.hsCode}` },
    { kind: 'rgi_comparator', title: `RGI y Comparador · ${dossier.hsCode}` },
    { kind: 'regulatory_diff', title: `Normativa · ${dossier.hsCode}` },
  ];
  for (const item of derived) {
    addArtifact(list, seen, {
      key: `${msg.id}:${item.kind}`, messageId: msg.id, kind: item.kind,
      code: dossier.hsCode, title: item.title, createdAt: msg.createdAt,
      versionNumber, isPrimary: false, emittedDirectly: false,
    });
  }
}

export function extractCanvasArtifacts(messages: readonly WorkspaceMessage[]): CanvasArtifactItem[] {
  const result: CanvasArtifactItem[] = [];
  const seen = new Set<string>();
  let version = 0;
  for (const msg of messages) {
    const canvas: readonly A2UICanvasComponent[] = msg.envelope?.canvasComponents ?? [];
    if (canvas.length === 0) continue;
    version += 1;
    collectMessageArtifacts(msg, version, result, seen);
  }
  return result;
}

export function resolveDefaultOpenKeys(artifacts: readonly CanvasArtifactItem[]): string[] {
  if (artifacts.length === 0) return [];
  const maxVersion = Math.max(...artifacts.map((a) => a.versionNumber));
  const emitted = artifacts.filter((a) => a.versionNumber === maxVersion && a.emittedDirectly);
  if (emitted.length > 0) return emitted.map((a) => a.key);
  const first = artifacts.find((a) => a.versionNumber === maxVersion);
  return first ? [first.key] : [];
}

/** Converts a live pending streaming descriptor into a CanvasArtifactItem tab entry. */
export function toPendingCanvasArtifactItem(pending: PendingCanvasArtifact): CanvasArtifactItem {
  return {
    key: pending.key,
    messageId: pending.key,
    kind: pending.kind,
    kindLabel: pending.kindLabel,
    code: 'En curso',
    title: pending.subject ?? pending.phaseLabel,
    createdAt: pending.startedAt ?? '',
    versionNumber: Number.MAX_SAFE_INTEGER,
    isPrimary: true,
    emittedDirectly: true,
    pending: true,
    phaseLabel: pending.phaseLabel,
    progressPct: pending.progressPct,
  };
}

/** Resolves open tabs, active item, and target components when CanvasPane renders standalone without useCanvasTabs. */
export function resolveStandaloneCanvasPane(params: {
  components: readonly A2UICanvasComponent[];
  messages?: readonly WorkspaceMessage[];
  activeTab: CanvasTabType;
  jurisdictionId: string;
  activeArtifactId: string | null;
}) {
  const source = params.messages ?? (params.components.length > 0 ? [{
    id: params.activeArtifactId ?? 'canvas-current', role: 'assistant' as const, text: '', createdAt: '',
    jurisdictionId: params.jurisdictionId, envelope: { inlineComponents: [], canvasComponents: [...params.components] } as unknown as WorkspaceMessage['envelope'],
  }] : []);
  const artifacts = extractCanvasArtifacts(source);
  const fallbackKind = mapCanvasTabToArtifactKind(params.activeTab);
  const match = artifacts.find((a) => (!params.activeArtifactId || a.messageId === params.activeArtifactId) && a.kind === fallbackKind) ?? artifacts[0] ?? null;
  const defaultKeys = new Set(resolveDefaultOpenKeys(artifacts));
  const openTabs = artifacts.filter((a) => defaultKeys.has(a.key) || a.key === match?.key);
  const targetComponents = (match && params.messages?.find((m) => m.id === match.messageId)?.envelope?.canvasComponents) ?? params.components;
  return { artifacts, openTabs, activeItem: match, targetComponents };
}
