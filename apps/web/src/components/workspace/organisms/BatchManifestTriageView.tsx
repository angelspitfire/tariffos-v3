'use client';

import { useMemo, useState } from 'react';
import type { A2UIBatchItem, A2UIBatchManifestComponent, JurisdictionConfig } from '@tariffos/shared-types';
import { downloadBatchManifestCsv, downloadBatchManifestPdf } from '@/lib/workspace/batch-export';
import { reclassifyBatchItemClient } from '@/lib/workspace/batch-reclassify-client';
import {
  filterBatchItems,
  isHighConfidenceAutoApprovable,
  mergeBatchOverrides,
} from '@/lib/workspace/batch-triage-helpers';
import { BatchManifestTable } from '../molecules/BatchManifestTable';
import { BatchTriageBanner } from '../molecules/BatchTriageBanner';
import { BatchTriageToolbar, type BatchStatusFilter } from '../molecules/BatchTriageToolbar';
import { BatchItemInspector, type BatchItemConfirmation } from './BatchItemInspector';

export interface BatchManifestTriageViewProps {
  manifest?: A2UIBatchManifestComponent;
  component?: A2UIBatchManifestComponent;
  jurisdiction?: JurisdictionConfig;
  onConfirmItem?: (lineNumber: number, update: BatchItemConfirmation) => void;
  onReclassifyItem?: (lineNumber: number, answers: Record<string, string>) => Promise<Partial<A2UIBatchItem> | null>;
  onItemsChange?: (items: A2UIBatchItem[]) => void;
  onOpenItemDossier?: (lineNumber: number) => void;
}

export function BatchManifestTriageView({
  manifest,
  component,
  jurisdiction,
  onConfirmItem,
  onReclassifyItem,
  onItemsChange,
  onOpenItemDossier,
}: BatchManifestTriageViewProps) {
  const source = manifest ?? component;
  const [editsState, setEditsState] = useState<{
    source: A2UIBatchManifestComponent | undefined;
    overrides: Record<number, Partial<A2UIBatchItem>>;
  }>({ source, overrides: {} });
  const [selectedLine, setSelectedLine] = useState<number | null>(() => source?.items[0]?.lineNumber ?? null);
  const [triageMode, setTriageMode] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [reclassifyingLine, setReclassifyingLine] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<BatchStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const items = useMemo(() => {
    const activeOverrides = editsState.source === source ? editsState.overrides : {};
    return (source?.items ?? []).map((item) => (activeOverrides[item.lineNumber] ? { ...item, ...activeOverrides[item.lineNumber] } : item));
  }, [editsState, source]);

  const pendingItems = useMemo(() => items.filter((item) => item.status === 'needs_review'), [items]);
  const highConfidenceItems = useMemo(() => pendingItems.filter(isHighConfidenceAutoApprovable), [pendingItems]);
  const filteredItems = useMemo(() => filterBatchItems(items, statusFilter, searchQuery), [items, statusFilter, searchQuery]);

  if (!source) return null;

  const activeItem = items.find((item) => item.lineNumber === selectedLine) ?? items[0] ?? null;

  const handleStartTriage = () => {
    const firstPending = pendingItems[0];
    if (!firstPending) return;
    setTriageMode(true);
    setSelectedLine(firstPending.lineNumber);
  };

  const handleSkipPending = () => {
    if (pendingItems.length === 0) return;
    const currentIdx = pendingItems.findIndex((item) => item.lineNumber === activeItem?.lineNumber);
    const next = pendingItems[(currentIdx + 1) % pendingItems.length];
    if (next) setSelectedLine(next.lineNumber);
  };

  const applyOverrides = (patchByLine: Record<number, Partial<A2UIBatchItem>>) => {
    const nextItems = items.map((item) => (patchByLine[item.lineNumber] ? { ...item, ...patchByLine[item.lineNumber] } : item));
    setEditsState((prev) => ({ source, overrides: mergeBatchOverrides(prev.source === source ? prev.overrides : {}, patchByLine) }));
    onItemsChange?.(nextItems);
    return nextItems;
  };

  const handleConfirmItem = (lineNumber: number, update: BatchItemConfirmation) => {
    const nextItems = applyOverrides({
      [lineNumber]: {
        hsCode: update.hsCode,
        adValoremPercent: update.adValoremPercent,
        legalRegime: update.legalRegime,
        operatorAnswers: update.answers,
        ...(update.merceologicalSheet ? { merceologicalSheet: update.merceologicalSheet } : {}),
        status: 'classified',
        workflowItemState: 'classified',
      },
    });
    onConfirmItem?.(lineNumber, update);
    if (!triageMode) {
      setInspectorOpen(false);
      return;
    }
    const nextPending = nextItems.find((item) => item.status === 'needs_review' && item.lineNumber !== lineNumber);
    if (nextPending) setSelectedLine(nextPending.lineNumber);
    else setTriageMode(false);
  };

  const handleApproveHighConfidence = () => {
    if (highConfidenceItems.length === 0) return;
    const patchByLine: Record<number, Partial<A2UIBatchItem>> = {};
    for (const item of highConfidenceItems) {
      patchByLine[item.lineNumber] = { status: 'classified', workflowItemState: 'classified' };
      onConfirmItem?.(item.lineNumber, {
        hsCode: item.hsCode,
        adValoremPercent: item.adValoremPercent,
        legalRegime: item.legalRegime,
        answers: item.operatorAnswers ?? {},
      });
    }
    const nextItems = applyOverrides(patchByLine);
    const remainingPending = nextItems.find((item) => item.status === 'needs_review');
    if (remainingPending) setSelectedLine(remainingPending.lineNumber);
    else setTriageMode(false);
  };

  const handleReclassify = async (item: A2UIBatchItem, answers: Record<string, string>) => {
    setReclassifyingLine(item.lineNumber);
    try {
      const updated = onReclassifyItem
        ? await onReclassifyItem(item.lineNumber, answers)
        : await reclassifyBatchItemClient({
            description: item.description,
            countryCode: jurisdiction?.countryCode ?? 'VE',
            sku: item.skuOrRef,
            answers,
          });
      if (updated) applyOverrides({ [item.lineNumber]: { ...updated, operatorAnswers: answers } });
    } finally {
      setReclassifyingLine(null);
    }
  };

  const totalFob = items.reduce((sum, item) => sum + item.fobValue, 0);
  const jurisdictionLabel = jurisdiction ? `${jurisdiction.country} (${jurisdiction.authority})` : undefined;

  return (
    <div className="space-y-4 p-4">
      <BatchTriageToolbar
        title={source.title}
        currencyCode={source.currencyCode}
        totalCount={items.length}
        pendingCount={pendingItems.length}
        totalFob={totalFob}
        documentMeta={{
          documentReference: source.documentReference, documentDate: source.documentDate,
          shipper: source.shipper, consignee: source.consignee,
          countryOfOrigin: source.countryOfOrigin, routeOrIncoterm: source.routeOrIncoterm,
          totalDeclaredValue: source.totalDeclaredValue,
        }}
        statusFilter={statusFilter} searchQuery={searchQuery}
        onStatusFilterChange={setStatusFilter} onSearchChange={setSearchQuery}
        onStartTriage={handleStartTriage}
        highConfidencePendingCount={highConfidenceItems.length}
        isEditingItem={inspectorOpen}
        onApproveHighConfidence={handleApproveHighConfidence}
        onToggleInspectItem={triageMode ? undefined : () => setInspectorOpen((prev) => !prev)}
        onExportCsv={() => downloadBatchManifestCsv(source.title, source.currencyCode, items)}
        onExportPdf={() => downloadBatchManifestPdf(source.title, source.currencyCode, items, jurisdictionLabel)}
      />

      {triageMode && pendingItems.length > 0 ? (
        <BatchTriageBanner pendingCount={pendingItems.length} onSkip={handleSkipPending} onExit={() => setTriageMode(false)} />
      ) : null}

      {(triageMode || inspectorOpen) && activeItem ? (
        <BatchItemInspector
          key={`${activeItem.lineNumber}-${activeItem.hsCode}-${activeItem.confidencePct ?? ''}`}
          item={activeItem}
          onConfirm={(update) => handleConfirmItem(activeItem.lineNumber, update)}
          onReclassify={(answers) => handleReclassify(activeItem, answers)}
          isReclassifying={reclassifyingLine === activeItem.lineNumber}
        />
      ) : null}

      <BatchManifestTable
        items={filteredItems}
        selectedLine={activeItem?.lineNumber ?? null}
        onSelectLine={(lineNumber) => {
          setSelectedLine(lineNumber);
          if (!triageMode && !inspectorOpen) onOpenItemDossier?.(lineNumber);
        }}
        onOpenDossier={onOpenItemDossier}
      />
    </div>
  );
}
