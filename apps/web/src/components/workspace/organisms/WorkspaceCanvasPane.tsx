'use client';

import { useState } from 'react';
import { Scale } from 'lucide-react';
import type {
  A2UICanvasComponent, A2UIComparisonCandidate, AgencyMemberSummary, AgencyRole,
  ApprovalWorkflowMode, CanvasTabType, JurisdictionConfig, ProcessActivityEvent, UserProfileSettings,
} from '@tariffos/shared-types';
import type { ThreadArtifactSummary } from '@/lib/workspace/artifact-versions';
import { resolveStandaloneCanvasPane, type CanvasArtifactItem, type CanvasArtifactKind } from '@/lib/workspace/canvas-artifacts';
import type { PendingCanvasArtifact } from '@/lib/workspace/canvas-streaming';
import { resolveEffectiveCanvasTab } from '@/lib/workspace/canvas-tabs';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { useOptionalCanvasActions } from '../context/CanvasActionsContext';
import { useOptionalWorkspaceSession } from '../context/WorkspaceSessionContext';
import { CanvasArtifactDrawer } from '../molecules/CanvasArtifactDrawer';
import { CanvasTabBar } from '../molecules/CanvasTabBar';
import type { TechnicalSpecItem } from '../molecules/MerceologicalSpecsCard';
import type { BatchItemConfirmation } from './BatchItemInspector';
import { CanvasArtifactRenderer } from './CanvasArtifactRenderer';
import { ChangeTimelineModal } from './ChangeTimelineModal';

export interface WorkspaceCanvasPaneProps {
  components?: readonly A2UICanvasComponent[];
  messages?: readonly WorkspaceMessage[];
  activeTab?: CanvasTabType;
  jurisdiction?: JurisdictionConfig;
  profile?: UserProfileSettings;
  agencyRole?: AgencyRole;
  teamMembers?: readonly AgencyMemberSummary[];
  assignedToUserId?: string | null;
  processEvents?: readonly ProcessActivityEvent[];
  onSelectTab?: (tab: CanvasTabType) => void;
  onApproveDossier?: () => void;
  onRequestDossierReview?: (note: string, assignedToUserId?: string | null, targetName?: string) => void;
  onSaveSku?: () => void;
  onSaveSignature?: (payload: { fullName: string; brokerLicense: string; signatureDataUrl: string }) => void;
  onExportPdf?: () => void;
  onConfirmBatchItem?: (lineNumber: number, update: BatchItemConfirmation) => void;
  onAdoptCandidate?: (candidate: A2UIComparisonCandidate) => void;
  onDecideFiscalProposal?: (proposalId: string, decision: 'approved' | 'rejected', lineNumber?: number) => void | boolean | Promise<void | boolean>;
  onChangeWorkflowMode?: (mode: ApprovalWorkflowMode) => void;
  onReevaluateSpecs?: (updatedSpecs: TechnicalSpecItem[]) => void;
  artifacts?: readonly ThreadArtifactSummary[];
  activeArtifactId?: string | null;
  onSelectArtifact?: (artifactId: string) => void;
  canvasArtifacts?: readonly CanvasArtifactItem[];
  openTabs?: readonly CanvasArtifactItem[];
  activeArtifactKey?: string | null;
  activePending?: PendingCanvasArtifact | null;
  unseenArtifactKeys?: readonly string[];
  onSelectArtifactTab?: (key: string) => void;
  onCloseArtifactTab?: (key: string) => void;
  onOpenArtifactFromDrawer?: (messageId: string | null, kind: CanvasArtifactKind) => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onCloseCanvas?: () => void;
}

const EMPTY_ARTIFACTS: readonly ThreadArtifactSummary[] = [];
const EMPTY_COMPONENTS: readonly A2UICanvasComponent[] = [];
const EMPTY_UNSEEN_KEYS: readonly string[] = [];

function CanvasEmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink">
        <Scale className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="mt-3 text-sm font-semibold text-ink-primary">Canvas de Dictamen y Liquidación CIF</h2>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
        Describe una mercancía o carga una factura comercial en esta tarea para generar automáticamente el dictamen RGI, el cálculo CIF y el triage de lote.
      </p>
    </div>
  );
}

function resolveCanvasPaneProps(
  props: WorkspaceCanvasPaneProps,
  s: ReturnType<typeof useOptionalWorkspaceSession>,
  c: ReturnType<typeof useOptionalCanvasActions>,
) {
  const components = props.components ?? c?.activeComponents ?? EMPTY_COMPONENTS;
  const messages = props.messages ?? s?.visibleActiveThread?.messages;
  const activeTab = props.activeTab ?? c?.activeTab ?? 'dossier';
  const jurisdiction = (props.jurisdiction ?? s?.jurisdiction)!;
  const profile = (props.profile ?? s?.profile)!;
  const openTabs = props.openTabs ?? c?.openTabs;
  const canvasArtifacts = props.canvasArtifacts ?? c?.canvasArtifacts;
  const activeArtifactKey = props.activeArtifactKey ?? c?.activeArtifactKey ?? null;
  const activeArtifactId = props.activeArtifactId !== undefined ? props.activeArtifactId : (c?.activeArtifactId ?? null);
  const activePending = props.activePending !== undefined ? props.activePending : (c?.activePending ?? null);
  const standalone = openTabs === undefined || canvasArtifacts === undefined
    ? resolveStandaloneCanvasPane({ components, messages, activeTab, jurisdictionId: jurisdiction.id, activeArtifactId })
    : null;
  const allArtifacts = standalone ? standalone.artifacts : canvasArtifacts!;
  const effectiveOpenTabs = standalone ? standalone.openTabs : openTabs!;
  const resolvedActiveItem = standalone
    ? standalone.activeItem
    : (activeArtifactKey
        ? (allArtifacts.find((a) => a.key === activeArtifactKey) ?? effectiveOpenTabs.find((a) => a.key === activeArtifactKey))
        : undefined) ?? effectiveOpenTabs[0] ?? null;
  const targetComponents = standalone ? standalone.targetComponents : components;
  const resolvedTab = standalone ? resolveEffectiveCanvasTab(targetComponents, resolvedActiveItem?.kind ?? activeTab) : activeTab;

  const activeKey = resolvedActiveItem?.key ?? null;
  const activeArtifactMsgId = resolvedActiveItem?.messageId ?? activeArtifactId;
  const onOpenFromDrawer = props.onOpenArtifactFromDrawer ?? c?.onOpenArtifactFromDrawer;
  const onSelectTab = props.onSelectTab ?? c?.onSelectTab;
  const onSelectArtifact = props.onSelectArtifact ?? c?.onSelectArtifact;

  const emitted = allArtifacts.filter((a) => a.emittedDirectly);
  const drawerPrimary = emitted.length > 0 ? emitted : allArtifacts;
  const openKeySet = new Set(effectiveOpenTabs.map((t) => t.key));
  const closedArtifactsCount = drawerPrimary.filter((a) => !openKeySet.has(a.key)).length;
  const availableContextualKinds: CanvasArtifactKind[] = (['calculator', 'rgi_comparator', 'regulatory_diff'] as const).filter((kind) =>
    allArtifacts.some((a) => (activeArtifactMsgId ? a.messageId === activeArtifactMsgId : true) && a.kind === kind),
  );

  return {
    isEmpty: components.length === 0 && effectiveOpenTabs.length === 0 && !activePending,
    artifacts: props.artifacts ?? c?.threadArtifacts ?? EMPTY_ARTIFACTS,
    onSelectArtifact,
    tabBar: {
      openTabs: effectiveOpenTabs, activeKey,
      unseenKeys: props.unseenArtifactKeys ?? c?.unseenArtifactKeys ?? EMPTY_UNSEEN_KEYS,
      totalArtifactsCount: drawerPrimary.length, closedArtifactsCount, availableContextualKinds,
      onOpenContextualKind: (kind: CanvasArtifactKind) => {
        if (onOpenFromDrawer) onOpenFromDrawer(activeArtifactMsgId, kind);
        else onSelectTab?.(kind);
      },
      versionsCount: (props.artifacts ?? c?.threadArtifacts ?? EMPTY_ARTIFACTS).length,
      isFullscreen: props.isFullscreen ?? c?.canvasFullscreen,
      onToggleFullscreen: props.onToggleFullscreen ?? c?.onToggleFullscreen,
      onCloseCanvas: props.onCloseCanvas ?? c?.onCloseCanvas,
      onSelectTab: (key: string) => {
        const direct = props.onSelectArtifactTab ?? c?.onSelectArtifactTab;
        if (direct) return direct(key);
        const item = allArtifacts.find((a) => a.key === key);
        if (item) { onSelectTab?.(item.kind); if (item.messageId !== activeArtifactId) onSelectArtifact?.(item.messageId); }
      },
      onCloseTab: (key: string) => {
        const direct = props.onCloseArtifactTab ?? c?.onCloseArtifactTab;
        return direct ? direct(key) : (props.onCloseCanvas ?? c?.onCloseCanvas)?.();
      },
    },
    drawer: {
      artifacts: allArtifacts, openKeys: effectiveOpenTabs.map((t) => t.key), activeKey,
      onSelectArtifact: (art: CanvasArtifactItem) => {
        if (onOpenFromDrawer) onOpenFromDrawer(art.messageId, art.kind);
        else { onSelectTab?.(art.kind); onSelectArtifact?.(art.messageId); }
      },
    },
    renderer: {
      renderKey: activePending?.key ?? activeKey ?? resolvedTab, activeTab: resolvedTab,
      pendingArtifact: activePending, components: targetComponents, messages,
      activeArtifactId: activeArtifactMsgId, jurisdiction, profile, workflowMode: profile.approvalWorkflowMode,
      agencyRole: props.agencyRole ?? s?.agencyRole, teamMembers: props.teamMembers ?? s?.team.members,
      assignedToUserId: props.assignedToUserId !== undefined ? props.assignedToUserId : (s?.visibleActiveThread?.assignedToUserId ?? null),
      processEvents: props.processEvents ?? s?.visibleActiveThread?.processEvents,
      onApproveDossier: (props.onApproveDossier ?? c?.onApproveDossier)!,
      onRequestDossierReview: (props.onRequestDossierReview ?? c?.onRequestDossierReview)!,
      onChangeWorkflowMode: props.onChangeWorkflowMode ?? c?.onChangeWorkflowMode,
      onReevaluateSpecs: props.onReevaluateSpecs ?? c?.onReevaluateSpecs,
      onSaveSku: (props.onSaveSku ?? c?.onSaveSku)!,
      onSaveSignature: (props.onSaveSignature ?? c?.onSaveSignature)!,
      onExportPdf: (props.onExportPdf ?? c?.onExportPdf)!,
      onConfirmBatchItem: (props.onConfirmBatchItem ?? c?.onConfirmBatchItem)!,
      onAdoptCandidate: props.onAdoptCandidate ?? c?.onAdoptCandidate,
      onDecideFiscalProposal: props.onDecideFiscalProposal ?? c?.onDecideFiscalProposal,
      onOpenRgi: () => (onOpenFromDrawer ? onOpenFromDrawer(activeArtifactMsgId, 'rgi_comparator') : onSelectTab?.('rgi_comparator')),
    },
  };
}

export function WorkspaceCanvasPane(props: WorkspaceCanvasPaneProps) {
  const s = useOptionalWorkspaceSession();
  const c = useOptionalCanvasActions();
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const m = resolveCanvasPaneProps(props, s, c);

  if (m.isEmpty) return <CanvasEmptyState />;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-surface-panel">
      <CanvasTabBar {...m.tabBar} drawerOpen={drawerOpen} onToggleDrawer={() => setDrawerOpen((p) => !p)} onOpenTimeline={() => setTimelineOpen(true)} />
      <div className="relative flex-1 overflow-y-auto">
        <CanvasArtifactDrawer {...m.drawer} open={drawerOpen} onClose={() => setDrawerOpen(false)} />
        <CanvasArtifactRenderer {...m.renderer} isTrialPlan={Boolean(s?.plan.isTrial && !s.plan.isUnlimited)} />
      </div>
      {timelineOpen && m.onSelectArtifact ? (
        <ChangeTimelineModal open={timelineOpen} artifacts={m.artifacts} onClose={() => setTimelineOpen(false)} onSelectArtifact={m.onSelectArtifact} />
      ) : null}
    </div>
  );
}
