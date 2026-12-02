'use client';

import { useState } from 'react';
import { Scale } from 'lucide-react';
import type {
  A2UICanvasComponent,
  AgencyMemberSummary,
  AgencyRole,
  ApprovalWorkflowMode,
  CanvasTabType,
  JurisdictionConfig,
  ProcessActivityEvent,
  UserProfileSettings,
} from '@tariffos/shared-types';
import type { ThreadArtifactSummary } from '@/lib/workspace/artifact-versions';
import {
  extractCanvasArtifacts,
  mapCanvasTabToArtifactKind,
  resolveDefaultOpenKeys,
  type CanvasArtifactItem,
  type CanvasArtifactKind,
} from '@/lib/workspace/canvas-artifacts';
import type { PendingCanvasArtifact } from '@/lib/workspace/canvas-streaming';
import { resolveEffectiveCanvasTab } from '@/lib/workspace/canvas-tabs';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { CanvasArtifactDrawer } from '../molecules/CanvasArtifactDrawer';
import { CanvasArtifactRenderer } from '../molecules/CanvasArtifactRenderer';
import { CanvasTabBar } from '../molecules/CanvasTabBar';
import type { TechnicalSpecItem } from '../molecules/MerceologicalSpecsCard';
import type { BatchItemConfirmation } from './BatchItemInspector';
import { ChangeTimelineModal } from './ChangeTimelineModal';

export interface WorkspaceCanvasPaneProps {
  components: readonly A2UICanvasComponent[];
  messages?: readonly WorkspaceMessage[];
  activeTab: CanvasTabType;
  jurisdiction: JurisdictionConfig;
  profile: UserProfileSettings;
  agencyRole?: AgencyRole;
  teamMembers?: readonly AgencyMemberSummary[];
  assignedToUserId?: string | null;
  processEvents?: readonly ProcessActivityEvent[];
  onSelectTab: (tab: CanvasTabType) => void;
  onApproveDossier: () => void;
  onRequestDossierReview: (note: string, assignedToUserId?: string | null, targetName?: string) => void;
  onSaveSku: () => void;
  onSaveSignature: (payload: { fullName: string; brokerLicense: string; signatureDataUrl: string }) => void;
  onExportPdf: () => void;
  onConfirmBatchItem: (lineNumber: number, update: BatchItemConfirmation) => void;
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
const EMPTY_UNSEEN_KEYS: readonly string[] = [];

export function WorkspaceCanvasPane({
  components, messages, activeTab, jurisdiction, profile, agencyRole, teamMembers,
  assignedToUserId, processEvents, onSelectTab, onApproveDossier, onRequestDossierReview,
  onSaveSku, onSaveSignature, onExportPdf, onConfirmBatchItem, onChangeWorkflowMode,
  onReevaluateSpecs, artifacts = EMPTY_ARTIFACTS, activeArtifactId = null, onSelectArtifact,
  canvasArtifacts, openTabs, activeArtifactKey, activePending = null, unseenArtifactKeys = EMPTY_UNSEEN_KEYS,
  onSelectArtifactTab, onCloseArtifactTab, onOpenArtifactFromDrawer,
  isFullscreen, onToggleFullscreen, onCloseCanvas,
}: WorkspaceCanvasPaneProps) {
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const syntheticArtifacts = canvasArtifacts ?? extractCanvasArtifacts(
    messages ?? (components.length > 0 ? [{ id: activeArtifactId ?? 'canvas-current', role: 'assistant', text: '', createdAt: '', jurisdictionId: jurisdiction.id, envelope: { inlineComponents: [], canvasComponents: [...components] } as unknown as WorkspaceMessage['envelope'] }] : []),
  );
  const fallbackKind = mapCanvasTabToArtifactKind(resolveEffectiveCanvasTab(components, activeTab));
  const fallbackMatch = syntheticArtifacts.find((a) => (!activeArtifactId || a.messageId === activeArtifactId) && a.kind === fallbackKind) ?? syntheticArtifacts[0] ?? null;
  const defaultKeySet = new Set(resolveDefaultOpenKeys(syntheticArtifacts));
  const effectiveOpenTabs = openTabs ?? syntheticArtifacts.filter((a) => defaultKeySet.has(a.key) || a.key === fallbackMatch?.key);
  const resolvedActiveItem = (activeArtifactKey ? syntheticArtifacts.find((a) => a.key === activeArtifactKey) : undefined) ?? fallbackMatch;

  const targetComponents = (resolvedActiveItem && !resolvedActiveItem.pending ? messages?.find((m) => m.id === resolvedActiveItem.messageId)?.envelope?.canvasComponents : undefined) ?? components;
  const resolvedTab = resolveEffectiveCanvasTab(targetComponents, resolvedActiveItem?.kind ?? activeTab);

  if (components.length === 0 && effectiveOpenTabs.length === 0 && !activePending) {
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

  return (
    <div className="flex h-full flex-col overflow-hidden bg-surface-panel">
      <CanvasTabBar
        openTabs={effectiveOpenTabs}
        activeKey={resolvedActiveItem?.key ?? null}
        unseenKeys={unseenArtifactKeys}
        totalArtifactsCount={syntheticArtifacts.length}
        drawerOpen={drawerOpen}
        versionsCount={artifacts.length}
        isFullscreen={isFullscreen}
        onSelectTab={(key) => {
          if (onSelectArtifactTab) return onSelectArtifactTab(key);
          const item = syntheticArtifacts.find((a) => a.key === key);
          if (item) {
            onSelectTab(item.kind);
            if (item.messageId !== activeArtifactId) onSelectArtifact?.(item.messageId);
          }
        }}
        onCloseTab={(key) => (onCloseArtifactTab ? onCloseArtifactTab(key) : onCloseCanvas?.())}
        onToggleDrawer={() => setDrawerOpen((p) => !p)}
        onOpenTimeline={() => setTimelineOpen(true)}
        onToggleFullscreen={onToggleFullscreen}
        onCloseCanvas={onCloseCanvas}
      />

      <div className="relative flex-1 overflow-y-auto">
        <CanvasArtifactDrawer
          open={drawerOpen}
          artifacts={syntheticArtifacts}
          openKeys={effectiveOpenTabs.map((t) => t.key)}
          activeKey={resolvedActiveItem?.key ?? null}
          onSelectArtifact={(art) => {
            if (onOpenArtifactFromDrawer) onOpenArtifactFromDrawer(art.messageId, art.kind);
            else { onSelectTab(art.kind); onSelectArtifact?.(art.messageId); }
          }}
          onClose={() => setDrawerOpen(false)}
        />
        <CanvasArtifactRenderer
          renderKey={activePending?.key ?? resolvedActiveItem?.key ?? resolvedTab}
          activeTab={resolvedTab}
          pendingArtifact={activePending}
          components={targetComponents}
          messages={messages}
          activeArtifactId={resolvedActiveItem?.messageId ?? activeArtifactId}
          jurisdiction={jurisdiction}
          profile={profile}
          workflowMode={profile.approvalWorkflowMode}
          agencyRole={agencyRole}
          teamMembers={teamMembers}
          assignedToUserId={assignedToUserId}
          processEvents={processEvents}
          onApproveDossier={onApproveDossier}
          onRequestDossierReview={onRequestDossierReview}
          onChangeWorkflowMode={onChangeWorkflowMode}
          onReevaluateSpecs={onReevaluateSpecs}
          onSaveSku={onSaveSku}
          onSaveSignature={onSaveSignature}
          onExportPdf={onExportPdf}
          onConfirmBatchItem={onConfirmBatchItem}
          onOpenRgi={() => (onOpenArtifactFromDrawer ? onOpenArtifactFromDrawer(resolvedActiveItem?.messageId ?? null, 'rgi_comparator') : onSelectTab('rgi_comparator'))}
        />
      </div>

      {onSelectArtifact ? (
        <ChangeTimelineModal open={timelineOpen} artifacts={artifacts} onClose={() => setTimelineOpen(false)} onSelectArtifact={onSelectArtifact} />
      ) : null}
    </div>
  );
}
