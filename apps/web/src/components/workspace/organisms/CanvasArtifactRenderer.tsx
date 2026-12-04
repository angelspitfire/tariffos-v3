'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { m, useReducedMotion } from 'framer-motion';
import type {
  A2UICanvasComponent,
  A2UIComparisonCandidate,
  AgencyMemberSummary,
  AgencyRole,
  ApprovalWorkflowMode,
  CanvasTabType,
  JurisdictionConfig,
  ProcessActivityEvent,
  UserProfileSettings,
} from '@tariffos/shared-types';
import { resolveEffectiveCalculatorComponent } from '@/lib/workspace/calculator-fallback';
import type { PendingCanvasArtifact } from '@/lib/workspace/canvas-streaming';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { CanvasStreamingSkeleton } from '../molecules/CanvasStreamingSkeleton';
import type { TechnicalSpecItem } from '../molecules/MerceologicalSpecsCard';
import type { BatchItemConfirmation } from './BatchItemInspector';

const CanvasViewFallback = () => (
  <div className="p-4 text-xs text-ink-tertiary animate-pulse">Cargando vista...</div>
);

const BatchItemDossierDetail = dynamic(
  () => import('./BatchItemDossierDetail').then((m) => m.BatchItemDossierDetail),
  { loading: CanvasViewFallback },
);
const BatchManifestTriageView = dynamic(
  () => import('./BatchManifestTriageView').then((m) => m.BatchManifestTriageView),
  { loading: CanvasViewFallback },
);
const DossierView = dynamic(
  () => import('./DossierView').then((m) => m.DossierView),
  { loading: CanvasViewFallback },
);
const DutyCalculatorView = dynamic(
  () => import('./DutyCalculatorView').then((m) => m.DutyCalculatorView),
  { loading: CanvasViewFallback },
);
const HierarchyTreeView = dynamic(
  () => import('./HierarchyTreeView').then((m) => m.HierarchyTreeView),
  { loading: CanvasViewFallback },
);
const RegulatoryDiffView = dynamic(
  () => import('./RegulatoryDiffView').then((m) => m.RegulatoryDiffView),
  { loading: CanvasViewFallback },
);
const RgiPathAndComparatorView = dynamic(
  () => import('./RgiPathAndComparatorView').then((m) => m.RgiPathAndComparatorView),
  { loading: CanvasViewFallback },
);

export interface CanvasArtifactRendererProps {
  renderKey: string;
  activeTab: CanvasTabType;
  pendingArtifact?: PendingCanvasArtifact | null;
  components: readonly A2UICanvasComponent[];
  messages?: readonly WorkspaceMessage[];
  activeArtifactId: string | null;
  jurisdiction: JurisdictionConfig;
  profile: UserProfileSettings;
  workflowMode: ApprovalWorkflowMode;
  agencyRole?: AgencyRole;
  teamMembers?: readonly AgencyMemberSummary[];
  assignedToUserId?: string | null;
  processEvents?: readonly ProcessActivityEvent[];
  onApproveDossier: () => void;
  onRequestDossierReview: (note: string, assignedToUserId?: string | null, targetName?: string) => void;
  onChangeWorkflowMode?: (mode: ApprovalWorkflowMode) => void;
  onReevaluateSpecs?: (updatedSpecs: TechnicalSpecItem[]) => void;
  onSaveSku: () => void;
  onSaveSignature: (payload: { fullName: string; brokerLicense: string; signatureDataUrl: string }) => void;
  onExportPdf: () => void;
  onConfirmBatchItem: (lineNumber: number, update: BatchItemConfirmation) => void;
  onAdoptCandidate?: (candidate: A2UIComparisonCandidate) => void;
  onOpenRgi: () => void;
}

/** Smoothly animates incoming Canvas artifact views while respecting reduced motion. */
export function CanvasArtifactRenderer({
  renderKey, activeTab, pendingArtifact = null, components, messages, activeArtifactId, jurisdiction, profile, workflowMode,
  agencyRole, teamMembers, assignedToUserId, processEvents,
  onApproveDossier, onRequestDossierReview, onChangeWorkflowMode, onReevaluateSpecs,
  onSaveSku, onSaveSignature, onExportPdf, onConfirmBatchItem, onAdoptCandidate, onOpenRgi,
}: CanvasArtifactRendererProps) {
  const reduceMotion = useReducedMotion();
  const [inspectedBatchLine, setInspectedBatchLine] = useState<{ batchId: string; lineNumber: number } | null>(null);
  const dossier = components.find((c) => c.type === 'dossier');
  const hierarchy = components.find((c) => c.type === 'hierarchy');
  const comparison = components.find((c) => c.type === 'comparison');
  const batch = components.find((c) => c.type === 'batch_manifest');
  const effectiveCalculator = resolveEffectiveCalculatorComponent({
    components, jurisdiction, profile, messages, activeArtifactId,
  });

  if (pendingArtifact) {
    return <CanvasStreamingSkeleton pending={pendingArtifact} />;
  }

  return (
    <m.div
      key={renderKey}
      initial={reduceMotion ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
    >
      {activeTab === 'batch_manifest' && batch ? (
        inspectedBatchLine?.batchId === batch.id ? (
          <BatchItemDossierDetail
            batch={batch}
            lineNumber={inspectedBatchLine.lineNumber}
            jurisdiction={jurisdiction}
            profile={profile}
            workflowMode={workflowMode}
            agencyRole={agencyRole}
            teamMembers={teamMembers}
            assignedToUserId={assignedToUserId}
            processEvents={processEvents}
            onBackToBatch={() => setInspectedBatchLine(null)}
            onSelectLine={(lineNumber) => setInspectedBatchLine({ batchId: batch.id, lineNumber })}
            onConfirmBatchItem={onConfirmBatchItem}
            onRequestDossierReview={onRequestDossierReview}
            onChangeWorkflowMode={onChangeWorkflowMode}
            onReevaluateSpecs={onReevaluateSpecs}
            onSaveSku={onSaveSku}
            onSaveSignature={onSaveSignature}
            onExportPdf={onExportPdf}
            onOpenRgi={onOpenRgi}
          />
        ) : (
          <BatchManifestTriageView
            key={batch.id}
            manifest={batch}
            jurisdiction={jurisdiction}
            onConfirmItem={onConfirmBatchItem}
            onOpenItemDossier={(lineNumber) => setInspectedBatchLine({ batchId: batch.id, lineNumber })}
          />
        )
      ) : null}

      {activeTab === 'dossier' && dossier ? (
        <DossierView
          dossier={dossier} profile={profile} workflowMode={workflowMode} agencyRole={agencyRole}
          teamMembers={teamMembers} assignedToUserId={assignedToUserId} processEvents={processEvents}
          onApprove={onApproveDossier} onRequestReview={onRequestDossierReview} onChangeWorkflowMode={onChangeWorkflowMode}
          onReevaluateSpecs={onReevaluateSpecs} onSaveSku={onSaveSku} onSaveSignature={onSaveSignature}
          onExportPdf={onExportPdf} onOpenRgi={onOpenRgi}
        />
      ) : null}

      {activeTab === 'calculator' && effectiveCalculator ? (
        <DutyCalculatorView key={effectiveCalculator.id} calculator={effectiveCalculator} jurisdiction={jurisdiction} dossier={dossier} />
      ) : null}

      {(activeTab === 'rgi_comparator' || activeTab === 'comparison') ? (
        <RgiPathAndComparatorView dossier={dossier} comparison={comparison} hierarchy={hierarchy} onAdoptCandidate={onAdoptCandidate} />
      ) : null}

      {activeTab === 'hierarchy' && hierarchy ? (
        <div className="p-4"><HierarchyTreeView hierarchy={hierarchy} /></div>
      ) : null}

      {activeTab === 'regulatory_diff' ? <RegulatoryDiffView jurisdiction={jurisdiction} dossier={dossier} /> : null}
    </m.div>
  );
}
