'use client';

import { useMemo, useState } from 'react';
import type { A2UIBatchItem, A2UIBatchManifestComponent, JurisdictionConfig } from '@tariffos/shared-types';
import { reclassifyBatchItemClient } from '@/lib/workspace/batch-reclassify-client';
import { BatchManifestTable } from '../molecules/BatchManifestTable';
import { BatchTriageToolbar, type BatchStatusFilter } from '../molecules/BatchTriageToolbar';
import { BatchItemInspector, type BatchItemConfirmation } from './BatchItemInspector';

export interface BatchManifestTriageViewProps {
  manifest?: A2UIBatchManifestComponent;
  component?: A2UIBatchManifestComponent;
  jurisdiction?: JurisdictionConfig;
  onConfirmItem?: (lineNumber: number, update: BatchItemConfirmation) => void;
  onReclassifyItem?: (
    lineNumber: number,
    answers: Record<string, string>,
  ) => Promise<Partial<A2UIBatchItem> | null>;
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
  const [reclassifyingLine, setReclassifyingLine] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<BatchStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const items = useMemo(() => {
    const activeOverrides = editsState.source === source ? editsState.overrides : {};
    return (source?.items ?? []).map((item) =>
      activeOverrides[item.lineNumber] ? { ...item, ...activeOverrides[item.lineNumber] } : item,
    );
  }, [editsState, source]);

  const pendingItems = useMemo(() => items.filter((item) => item.status === 'needs_review'), [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.description.toLowerCase().includes(q) ||
        (item.skuOrRef?.toLowerCase().includes(q) ?? false) ||
        item.hsCode.toLowerCase().includes(q)
      );
    });
  }, [items, statusFilter, searchQuery]);

  if (!source) return null;

  const activeItem = items.find((item) => item.lineNumber === selectedLine) ?? items[0] ?? null;

  const handleStartTriage = () => {
    const firstPending = pendingItems[0];
    if (!firstPending) return;
    setTriageMode(true);
    setSelectedLine(firstPending.lineNumber);
  };

  const applyItemOverride = (lineNumber: number, itemOverride: Partial<A2UIBatchItem>) => {
    const nextItems: A2UIBatchItem[] = items.map((item) =>
      item.lineNumber === lineNumber ? { ...item, ...itemOverride } : item,
    );
    setEditsState((prev) => ({
      source,
      overrides: {
        ...(prev.source === source ? prev.overrides : {}),
        [lineNumber]: {
          ...(prev.source === source ? prev.overrides[lineNumber] : undefined),
          ...itemOverride,
        },
      },
    }));
    onItemsChange?.(nextItems);
    return nextItems;
  };

  const handleConfirmItem = (lineNumber: number, update: BatchItemConfirmation) => {
    const nextItems = applyItemOverride(lineNumber, {
      hsCode: update.hsCode,
      adValoremPercent: update.adValoremPercent,
      legalRegime: update.legalRegime,
      operatorAnswers: update.answers,
      ...(update.merceologicalSheet ? { merceologicalSheet: update.merceologicalSheet } : {}),
      status: 'classified',
      workflowItemState: 'classified',
    });
    onConfirmItem?.(lineNumber, update);

    const nextPending = nextItems.find((item) => item.status === 'needs_review' && item.lineNumber !== lineNumber);
    if (nextPending) {
      setSelectedLine(nextPending.lineNumber);
    } else {
      setTriageMode(false);
    }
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
      if (updated) {
        applyItemOverride(item.lineNumber, { ...updated, operatorAnswers: answers });
      }
    } finally {
      setReclassifyingLine(null);
    }
  };

  const totalFob = items.reduce((sum, item) => sum + item.fobValue, 0);

  return (
    <div className="space-y-4 p-4">
      <BatchTriageToolbar
        title={source.title}
        currencyCode={source.currencyCode}
        totalCount={items.length}
        pendingCount={pendingItems.length}
        totalFob={totalFob}
        statusFilter={statusFilter}
        searchQuery={searchQuery}
        onStatusFilterChange={setStatusFilter}
        onSearchChange={setSearchQuery}
        onStartTriage={handleStartTriage}
      />

      {triageMode && pendingItems.length > 0 ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          Modo Triage activo: confirma el ítem actual para avanzar automáticamente al siguiente pendiente ({pendingItems.length} restantes).
        </div>
      ) : null}

      {activeItem ? (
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
          if (!triageMode) onOpenItemDossier?.(lineNumber);
        }}
        onOpenDossier={onOpenItemDossier}
      />
    </div>
  );
}
