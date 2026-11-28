import { describe, expect, it } from 'vitest';
import type { BatchBannerState } from './use-batch-job';
import {
  arePendingArtifactsEqual,
  buildPendingBatchArtifact,
  extractPendingCanvasArtifactsFromEve,
  mergePendingCanvasArtifacts,
} from './canvas-streaming';

describe('canvas-streaming', () => {
  it('returns empty list when stream is not running', () => {
    const msgs = [
      {
        id: 'a-1',
        role: 'assistant',
        content: [
          {
            type: 'tool-call',
            toolCallId: 'call-1',
            toolName: 'classify_item',
            args: { description: 'Inversor solar' },
          },
        ],
      },
    ];
    expect(extractPendingCanvasArtifactsFromEve(msgs, false)).toEqual([]);
  });

  it('extracts pending Canvas artifacts only for Canvas-producing tools and ignores non-Canvas, settled, or errored tools', () => {
    const longDesc =
      'Transformador eléctrico trifásico de potencia nominal superior a 500 kVA con enfriamiento en aceite mineral';
    const msgs = [
      { id: 'u-1', role: 'user', content: [{ type: 'text', text: 'Hola' }] },
      {
        id: 'a-1',
        role: 'assistant',
        content: [
          { type: 'tool-call', toolCallId: 'c-bcv', toolName: 'get_bcv_rate', args: {} },
          { type: 'tool-call', toolCallId: 'c-web', toolName: 'web_search', args: { query: 'specs' } },
          { type: 'tool-call', toolCallId: 'c-search', toolName: 'search_tariff', args: { query: '8504' } },
          { type: 'tool-call', toolCallId: 'c-verify', toolName: 'verify_hs_code', args: { hsCode: '8504.40.90.00' } },
          { type: 'tool-call', toolCallId: 'c-clar', toolName: 'request_technical_clarification', args: {} },
          { type: 'tool-call', toolCallId: 'c-rev', toolName: 'request_dossier_review', args: {} },
          { type: 'tool-call', toolCallId: 'c-skill', toolName: 'eve__skill', args: { name: 've-rgi' } },
          {
            type: 'tool-call',
            toolCallId: 'c-settled',
            toolName: 'classify_item',
            args: { description: 'Ya resuelto' },
            result: { ok: true },
          },
          {
            type: 'tool-call',
            toolCallId: 'c-err',
            toolName: 'calculate_duties',
            args: { hsCode: '8504.40.90.00' },
            isError: true,
          },
          {
            type: 'tool-call',
            toolCallId: 'c-cls-old',
            toolName: 'classify_item',
            args: { description: 'Borrador previo' },
          },
          {
            type: 'tool-call',
            toolCallId: 'c-cls-live',
            toolName: 'classify_item',
            args: { description: longDesc },
            isPreliminary: true,
            result: { phase: 'Aplicando RGI 1→6…' },
          },
          {
            type: 'tool-call',
            toolCallId: 'c-calc-live',
            toolName: 'calculate_duties',
            args: { hsCode: '8504.40.90.00' },
          },
          {
            type: 'tool-call',
            toolCallId: 'c-batch-live',
            toolName: 'analyze_invoice_manifest',
            args: { documentReference: 'factura-1.xlsx' },
          },
        ],
      },
    ];

    const pending = extractPendingCanvasArtifactsFromEve(msgs, true);
    expect(pending).toHaveLength(3);
    expect(pending[0]).toMatchObject({
      key: 'pending:c-cls-live',
      kind: 'dossier',
      kindLabel: 'Dictamen',
      phaseLabel: 'Aplicando RGI 1→6…',
      subject: `${longDesc.slice(0, 71)}…`,
    });
    expect(pending[1]).toMatchObject({
      key: 'pending:c-calc-live',
      kind: 'calculator',
      kindLabel: 'Tributos CIF',
      phaseLabel: 'Calculando tributos y valor CIF…',
      subject: '8504.40.90.00',
    });
    expect(pending[2]).toMatchObject({
      key: 'pending:c-batch-live',
      kind: 'batch_manifest',
      kindLabel: 'Lote',
      phaseLabel: 'Analizando manifiesto en streaming…',
      subject: 'factura-1.xlsx',
    });
  });

  it('ignores streams that only invoke non-Canvas tools', () => {
    const msgs = [
      {
        id: 'a-1',
        role: 'assistant',
        content: [
          { type: 'tool-call', toolCallId: 'c-1', toolName: 'get_bcv_rate', args: {} },
          { type: 'tool-call', toolCallId: 'c-2', toolName: 'search_tariff', args: { query: 'motor' } },
        ],
      },
    ];
    expect(extractPendingCanvasArtifactsFromEve(msgs, true)).toEqual([]);
  });

  it('builds and merges batch upload banner without duplicating batch_manifest', () => {
    const banner: BatchBannerState = {
      fileName: 'manifiesto.csv',
      totalItems: 10,
      connectionStatus: 'polling',
      progress: {
        filingId: 'f1',
        stage: 'classifying',
        label: 'Clasificando 4/10 ítems…',
        completedItems: 4,
        totalItems: 10,
        progressPct: 40,
        ts: 1,
      },
    };
    const batchArt = buildPendingBatchArtifact(banner);
    expect(batchArt).toMatchObject({
      key: 'pending:batch-upload',
      kind: 'batch_manifest',
      kindLabel: 'Lote',
      phaseLabel: 'Clasificando 4/10 ítems…',
      subject: 'manifiesto.csv',
      progressPct: 40,
    });

    const eveDossier = extractPendingCanvasArtifactsFromEve(
      [
        {
          id: 'a-1',
          role: 'assistant',
          content: [{ type: 'tool-call', toolCallId: 'c-1', toolName: 'classify_item', args: {} }],
        },
      ],
      true,
    );
    const eveBatch = extractPendingCanvasArtifactsFromEve(
      [
        {
          id: 'a-2',
          role: 'assistant',
          content: [{ type: 'tool-call', toolCallId: 'c-b', toolName: 'analyze_invoice_manifest', args: {} }],
        },
      ],
      true,
    );

    expect(mergePendingCanvasArtifacts(eveDossier, banner).map((p) => p.kind)).toEqual([
      'dossier',
      'batch_manifest',
    ]);
    expect(mergePendingCanvasArtifacts(eveBatch, banner)).toHaveLength(1);
    expect(arePendingArtifactsEqual(eveDossier, [...eveDossier])).toBe(true);
    expect(arePendingArtifactsEqual(eveDossier, eveBatch)).toBe(false);
  });
});
