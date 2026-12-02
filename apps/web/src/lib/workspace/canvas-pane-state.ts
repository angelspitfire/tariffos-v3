import type { A2UICanvasComponent, CanvasTabType } from '@tariffos/shared-types';
import {
  extractCanvasArtifacts,
  mapCanvasTabToArtifactKind,
  resolveDefaultOpenKeys,
  type CanvasArtifactItem,
} from './canvas-artifacts';
import { resolveEffectiveCanvasTab } from './canvas-tabs';
import type { WorkspaceMessage } from './types';

/** Resolves open tabs, active item, target components, and tab for WorkspaceCanvasPane. */
export function resolveCanvasPaneState(params: {
  components: readonly A2UICanvasComponent[];
  messages?: readonly WorkspaceMessage[];
  activeTab: CanvasTabType;
  jurisdictionId: string;
  activeArtifactId: string | null;
  canvasArtifacts?: readonly CanvasArtifactItem[];
  openTabs?: readonly CanvasArtifactItem[];
  activeArtifactKey?: string | null;
}) {
  const syntheticSource =
    params.messages ??
    (params.components.length > 0
      ? [{
          id: params.activeArtifactId ?? 'canvas-current',
          role: 'assistant' as const,
          text: '',
          createdAt: '',
          jurisdictionId: params.jurisdictionId,
          envelope: {
            inlineComponents: [],
            canvasComponents: [...params.components],
          } as unknown as WorkspaceMessage['envelope'],
        }]
      : []);
  const syntheticArtifacts = params.canvasArtifacts ?? extractCanvasArtifacts(syntheticSource);
  const fallbackKind = mapCanvasTabToArtifactKind(resolveEffectiveCanvasTab(params.components, params.activeTab));
  const fallbackMatch =
    syntheticArtifacts.find(
      (a) => (!params.activeArtifactId || a.messageId === params.activeArtifactId) && a.kind === fallbackKind,
    ) ??
    syntheticArtifacts[0] ??
    null;
  const defaultKeySet = new Set(resolveDefaultOpenKeys(syntheticArtifacts));
  const effectiveOpenTabs =
    params.openTabs ?? syntheticArtifacts.filter((a) => defaultKeySet.has(a.key) || a.key === fallbackMatch?.key);
  const resolvedActiveItem =
    (params.activeArtifactKey ? syntheticArtifacts.find((a) => a.key === params.activeArtifactKey) : undefined) ??
    fallbackMatch;
  const targetComponents =
    (resolvedActiveItem && !resolvedActiveItem.pending
      ? params.messages?.find((m) => m.id === resolvedActiveItem.messageId)?.envelope?.canvasComponents
      : undefined) ?? params.components;
  const resolvedTab = resolveEffectiveCanvasTab(targetComponents, resolvedActiveItem?.kind ?? params.activeTab);

  return { syntheticArtifacts, effectiveOpenTabs, resolvedActiveItem, targetComponents, resolvedTab };
}
