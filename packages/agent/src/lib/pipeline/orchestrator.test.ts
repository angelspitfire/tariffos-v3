import { describe, expect, it, vi } from 'vitest';
import { classifyInvoiceBatch } from './orchestrator.js';
import type { PipelinePorts, TariffCandidateRecord } from './types.js';
import type { DecisionProvider } from '../decision/provider.js';

const LAPTOP_TARIFF: TariffCandidateRecord = {
  hsCode: '8471.30.90.90',
  description: 'Portable automatic data processing machines <=10kg, without TV tuner',
  adValoremRate: 16,
  ivaRate: 16,
  unit: 'u',
  permits: ['CONATEL'],
  score: 0.72,
};

function createBasePorts(overrides?: Partial<PipelinePorts>): PipelinePorts {
  return {
    findSkuPrecedent: vi.fn().mockResolvedValue(null),
    searchTariffCandidates: vi.fn().mockResolvedValue([LAPTOP_TARIFF]),
    getLegalNotes: vi.fn().mockResolvedValue([{ ref: 'Cap. 84 Nota 5(B)', text: 'CPU + input + output' }]),
    verifyHsCode: vi.fn().mockResolvedValue(LAPTOP_TARIFF),
    runRgiReasoning: vi.fn().mockResolvedValue({
      hsCode: '8471.30.90.90',
      confidenceLevel: 'Alto',
      confidencePct: 95,
      confidenceReason: 'Matches 8471.30.90.90 under RGI 1 and Note 5(B)',
      rgiSteps: [
        {
          rule: 'RGI 1',
          note: 'Cap. 84 Nota 5(B)',
          items: ['CPU + keyboard + display <= 10kg'],
          conclusion: '84.71',
        },
      ],
      alternatives: [],
      rejected: [],
      flags: [],
      unresolved: [],
      modelUsed: 'reasoning-model',
    }),
    ...overrides,
  };
}

describe('classifyInvoiceBatch', () => {
  it('blocks prohibited goods in Pre-Gate before calling RGI reasoning', async () => {
    const decisionProvider: DecisionProvider = {
      name: 'mock-system-one',
      classifyChoice: vi.fn().mockResolvedValue({
        choice: 'prohibited_tariff',
        confidence: 0.92,
      }),
    };
    const ports = createBasePorts({ decisionProvider });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Illicit narcotic substance', originCountry: 'CO', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(result.stats.blockedByPreGate).toBe(1);
    expect(result.lines[0]?.tierUsed).toBe('pre_gate_blocked');
    expect(result.lines[0]?.flags[0]?.type).toBe('blocking');
    expect(ports.runRgiReasoning).not.toHaveBeenCalled();
  });

  it('runs Pre-Gate concurrently with Tier 0 SKU lookup and hybrid retrieval', async () => {
    const events: string[] = [];
    let resolvePreGate!: (value: { choice: string; confidence: number }) => void;
    const preGatePromise = new Promise<{ choice: string; confidence: number }>((resolve) => {
      resolvePreGate = resolve;
    });

    const decisionProvider: DecisionProvider = {
      name: 'mock-system-one',
      classifyChoice: vi.fn().mockImplementation(() => {
        events.push('pre_gate_start');
        return preGatePromise;
      }),
    };

    const ports = createBasePorts({
      decisionProvider,
      findSkuPrecedent: vi.fn().mockImplementation(async () => {
        events.push('sku_start');
        return null;
      }),
      searchTariffCandidates: vi.fn().mockImplementation(async () => {
        events.push('retrieval_start');
        return [LAPTOP_TARIFF];
      }),
    });

    const batchPromise = classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Laptop computer 14 inch', originCountry: 'CN', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    await vi.waitFor(() => {
      expect(events).toContain('pre_gate_start');
    });
    expect(events).toContain('sku_start');
    expect(events).toContain('retrieval_start');

    resolvePreGate({ choice: 'allowed', confidence: 0.99 });
    const result = await batchPromise;
    expect(result.lines[0]?.tierUsed).not.toBe('pre_gate_blocked');
  });

  it('skips web grounding when DecisionProvider returns groundingNeed=skip and escalates deepMode on ambiguous_notes', async () => {
    const decisionProvider: DecisionProvider = {
      name: 'typesafe-jev',
      classifyChoice: vi.fn(),
      classifyMultiChoice: vi.fn().mockResolvedValue({
        compliance: { choice: 'allowed', confidence: 0.99 },
        groundingNeed: { choice: 'skip', confidence: 0.94 },
        rgiComplexity: { choice: 'ambiguous_notes', confidence: 0.91 },
      }),
    };
    const fetchWebSpecs = vi.fn().mockResolvedValue('extra specs');
    const ports = createBasePorts({ decisionProvider, fetchWebSpecs });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Laptop', originCountry: 'CN', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(fetchWebSpecs).not.toHaveBeenCalled();
    expect(ports.runRgiReasoning).toHaveBeenCalledWith(
      expect.objectContaining({ deepMode: true }),
    );
    expect(result.lines[0]?.decisionTelemetry).toMatchObject({
      provider: 'typesafe-jev',
      groundingDecision: 'skipped_by_decision',
      rgiComplexityRoute: 'deep_escalated',
    });
  });

  it('bypasses heavy Merceology LLM when Jev confirms sufficient_for_rgi and blocks Tier 1 Fast-Path for OGA domain', async () => {
    const decisionProvider: DecisionProvider = {
      name: 'typesafe-jev',
      classifyChoice: vi.fn(),
      classifyMultiChoice: vi.fn().mockResolvedValue({
        compliance: { choice: 'allowed', confidence: 0.99 },
        groundingNeed: { choice: 'skip', confidence: 0.95 },
        rgiComplexity: { choice: 'standard_fast', confidence: 0.92 },
        merceologySufficiency: { choice: 'sufficient_for_rgi', confidence: 0.94 },
        saSectionHint: { choice: 'machinery_84_85', confidence: 0.96 },
        likelyOgaDomain: { choice: 'telecom_conatel', confidence: 0.91 },
      }),
    };
    const evaluateMerceologyGate = vi.fn();
    const highScoreCandidate: TariffCandidateRecord = {
      ...LAPTOP_TARIFF,
      score: 0.95,
    };
    const ports = createBasePorts({
      decisionProvider,
      evaluateMerceologyGate,
      searchTariffCandidates: vi.fn().mockResolvedValue([highScoreCandidate]),
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Router Wi-Fi 6E Cisco Meraki MR46', originCountry: 'CN', cifValue: 800 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(evaluateMerceologyGate).not.toHaveBeenCalled();
    expect(result.lines[0]?.tierUsed).toBe('tier2_rgi');
    expect(result.lines[0]?.flags.some((f) => f.title.includes('CONATEL'))).toBe(true);
    expect(result.lines[0]?.decisionTelemetry).toMatchObject({
      saSectionHint: 'machinery_84_85',
      likelyOgaDomain: 'telecom_conatel',
      merceologyBypassed: true,
    });
  });

  it('reorders candidates using saSectionHint boost and skips query rewrite on missing_physical_specs', async () => {
    const decisionProvider: DecisionProvider = {
      name: 'typesafe-jev',
      classifyChoice: vi.fn(),
      classifyMultiChoice: vi.fn().mockResolvedValue({
        compliance: { choice: 'allowed', confidence: 0.99 },
        groundingNeed: { choice: 'missing_physical_specs', confidence: 0.9 },
        rgiComplexity: { choice: 'standard_fast', confidence: 0.9 },
        merceologySufficiency: { choice: 'missing_material', confidence: 0.88 },
        saSectionHint: { choice: 'machinery_84_85', confidence: 0.95 },
        likelyOgaDomain: { choice: 'none', confidence: 0.99 },
      }),
    };
    const metalCandidate: TariffCandidateRecord = {
      hsCode: '7318.15.00.00',
      description: 'Steel fasteners',
      adValoremRate: 15,
      ivaRate: 16,
      unit: 'kg',
      permits: [],
      score: 0.75,
    };
    const machineCandidate: TariffCandidateRecord = {
      ...LAPTOP_TARIFF,
      score: 0.72,
    };
    const rewriteQueryForTariff = vi.fn();
    const ports = createBasePorts({
      decisionProvider,
      rewriteQueryForTariff,
      searchTariffCandidates: vi.fn().mockResolvedValue([metalCandidate, machineCandidate]),
    });

    await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Equipo electrónico industrial', originCountry: 'CN', cifValue: 500 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(rewriteQueryForTariff).not.toHaveBeenCalled();
    expect(ports.runRgiReasoning).toHaveBeenCalledWith(
      expect.objectContaining({
        candidates: expect.arrayContaining([
          expect.objectContaining({ hsCode: '8471.30.90.90' }),
        ]),
      }),
    );
    const rgiCall = vi.mocked(ports.runRgiReasoning!).mock.calls[0]?.[0];
    expect(rgiCall?.candidates[0]?.hsCode).toBe('8471.30.90.90');
  });

  it('deduplicates identical invoice lines and computes deterministic duties per line CIF', async () => {
    const ports = createBasePorts();

    const result = await classifyInvoiceBatch(
      [
        { lineId: 'L1', sku: 'MBP-14', description: 'MacBook Pro 14', originCountry: 'CN', cifValue: 2000 },
        { lineId: 'L2', sku: 'MBP-14', description: 'MacBook Pro 14', originCountry: 'CN', cifValue: 4000 },
      ],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(result.stats.uniqueItems).toBe(1);
    expect(result.stats.tier2Hits).toBe(2);
    expect(ports.runRgiReasoning).toHaveBeenCalledTimes(1);
    expect(result.lines[0]?.duties.arancelAmount).toBe(320);
    expect(result.lines[1]?.duties.arancelAmount).toBe(640);
  });

  it('uses Tier 0 ProductMaster precedent with zero LLM reasoning calls', async () => {
    const ports = createBasePorts({
      findSkuPrecedent: vi.fn().mockResolvedValue({
        hsCode: '8471.30.90.90',
        officialDescription: LAPTOP_TARIFF.description,
        confidencePct: 99,
        approvedByBroker: true,
      }),
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L1', sku: 'MBP-14', description: 'MacBook Pro 14', originCountry: 'CN', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(result.stats.tier0Hits).toBe(1);
    expect(result.lines[0]?.tierUsed).toBe('tier0_sku');
    expect(ports.runRgiReasoning).not.toHaveBeenCalled();
  });

  it('enforces maxWebGrounding budget on short descriptions in Standard mode', async () => {
    const fetchWebSpecs = vi.fn().mockResolvedValue('1.84 kg aluminum laptop');
    const ports = createBasePorts({ fetchWebSpecs });

    const result = await classifyInvoiceBatch(
      [
        { lineId: 'L1', description: 'Laptop Dell XPS', originCountry: 'CN', cifValue: 500 },
        { lineId: 'L2', description: 'Router Cisco ISR', originCountry: 'CN', cifValue: 500 },
      ],
      ports,
      { tenantId: 't1', countryCode: 'VE', maxWebGrounding: 1, deepMode: false },
    );

    expect(result.stats.webGroundingUsed).toBe(1);
    expect(fetchWebSpecs).toHaveBeenCalledTimes(1);
  });

  it('enforces DEFAULT_MAX_WEB_GROUNDING_STANDARD (12) in Standard mode', async () => {
    const fetchWebSpecs = vi.fn().mockResolvedValue('specs');
    const ports = createBasePorts({ fetchWebSpecs });
    const items = Array.from({ length: 15 }, (_, idx) => ({
      lineId: `L${idx + 1}`,
      description: `Switch Cisco ${idx + 1}`,
      originCountry: 'CN',
      cifValue: 100,
    }));

    const result = await classifyInvoiceBatch(items, ports, {
      tenantId: 't1',
      countryCode: 'VE',
      deepMode: false,
    });

    expect(result.stats.webGroundingUsed).toBe(12);
    expect(fetchWebSpecs).toHaveBeenCalledTimes(12);
  });

  it('combines vector and lexical candidates and filters out off-chapter legal notes', async () => {
    const runRgiReasoning = vi.fn().mockResolvedValue({
      hsCode: '8471.30.90.90',
      confidenceLevel: 'Alto',
      confidencePct: 93,
      confidenceReason: 'Verified via hybrid retrieval',
      rgiSteps: [],
      alternatives: [],
      rejected: [],
      flags: [],
      unresolved: [],
      modelUsed: 'reasoning-model',
    });

    const ports = createBasePorts({
      searchVectorCandidates: vi.fn().mockResolvedValue([
        { ...LAPTOP_TARIFF, hsCode: '8471.30.12.90', score: 0.8 },
        { ...LAPTOP_TARIFF, hsCode: '8471.30.90.90', score: 0.75 },
      ]),
      searchTariffCandidates: vi.fn().mockResolvedValue([
        { ...LAPTOP_TARIFF, hsCode: '8471.30.90.90', score: 0.72 },
        { ...LAPTOP_TARIFF, hsCode: '8471.30.12.90', score: 0.71 },
      ]),
      getLegalNotes: vi.fn().mockResolvedValue([
        { ref: 'Cap. 84 Nota 5(B)', text: 'Valid chapter 84 note' },
        { ref: 'Cap. 91 Nota 2', text: 'Irrelevant chapter 91 note', chapter: '91' },
      ]),
      runRgiReasoning,
    });

    await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Laptop computer 14 inch aluminum', originCountry: 'CN', cifValue: 1200 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    const passedInput = runRgiReasoning.mock.calls[0]?.[0] as { notes: Array<{ ref: string }> };
    expect(passedInput.notes.map((n) => n.ref)).toEqual(['Cap. 84 Nota 5(B)']);
  });

  it('flags official schedule audit discrepancy when verifyHsCode returns a different code', async () => {
    const ports = createBasePorts({
      verifyHsCode: vi.fn().mockResolvedValue({
        ...LAPTOP_TARIFF,
        hsCode: '8471.30.19.90',
      }),
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Laptop computer 14 inch aluminum', originCountry: 'CN', cifValue: 1200 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(result.lines[0]?.verifiedAgainstDb).toBe(false);
    expect(result.lines[0]?.flags.some((f) => f.title.includes('Auditoría'))).toBe(true);
  });

  it('emits real stage progress events in order during Tier 2 classification', async () => {
    const ports = createBasePorts();
    const stages: string[] = [];

    await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Laptop computer 14 inch aluminum', originCountry: 'CN', cifValue: 1200 }],
      ports,
      {
        tenantId: 't1',
        countryCode: 'VE',
        onProgress: (event) => stages.push(event.stage),
      },
    );

    expect(stages).toEqual([
      'pre_gate',
      'sku_lookup',
      'hybrid_retrieval',
      'rgi_reasoning',
      'verifying_tariff',
    ]);
  });

  it('propagates RGI tokenUsage onto Tier 2 ClassificationLinePayload', async () => {
    const ports = createBasePorts({
      runRgiReasoning: vi.fn().mockResolvedValue({
        hsCode: '8471.30.90.90',
        confidenceLevel: 'Alto',
        confidencePct: 95,
        confidenceReason: 'Verified',
        rgiSteps: [],
        alternatives: [],
        rejected: [],
        flags: [],
        unresolved: [],
        modelUsed: 'nvidia/nemotron-3.5-super-vl',
        tokenUsage: { inputTokens: 4200, outputTokens: 980 },
      }),
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Laptop computer 14 inch aluminum', originCountry: 'CN', cifValue: 1200 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(result.lines[0]?.tokenUsage).toEqual({ inputTokens: 4200, outputTokens: 980 });
  });

  it('always formats tariff codes with dots across hsCode, alternatives, and rejected', async () => {
    const ports = createBasePorts({
      searchTariffCandidates: vi.fn().mockResolvedValue([
        { ...LAPTOP_TARIFF, hsCode: '8471309090', score: 0.72 },
        { ...LAPTOP_TARIFF, hsCode: '8471301990', score: 0.68 },
      ]),
      verifyHsCode: vi.fn().mockResolvedValue({ ...LAPTOP_TARIFF, hsCode: '8471309090' }),
      runRgiReasoning: vi.fn().mockResolvedValue({
        hsCode: '8471309090',
        confidenceLevel: 'Alto',
        confidencePct: 95,
        confidenceReason: 'Verified',
        rgiSteps: [],
        alternatives: [
          {
            code: '8471301990',
            desc: 'Alt',
            confLevel: 'medio',
            confPct: 20,
            whyApply: 'Alt',
            whyNot: 'Less specific',
          },
        ],
        rejected: [{ code: '8517624100', reason: 'Not telecom' }],
        flags: [],
        unresolved: [],
        modelUsed: 'test-model',
      }),
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Laptop computer 14 inch aluminum', originCountry: 'CN', cifValue: 1200 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(result.lines[0]?.hsCode).toBe('8471.30.90.90');
    expect(result.lines[0]?.alternatives[0]?.code).toBe('8471.30.19.90');
    expect(result.lines[0]?.rejected[0]?.code).toBe('8517.62.41.00');
  });

  it('expands sibling subheadings and propagates customsFee, BK/BIT flags, and trade remedies', async () => {
    const runRgiReasoning = vi.fn().mockResolvedValue({
      hsCode: '7318.15.00.20',
      confidenceLevel: 'Alto',
      confidencePct: 91,
      confidenceReason: 'Tornillo hexagonal roscado acero',
      rgiSteps: [],
      alternatives: [],
      rejected: [],
      flags: [],
      unresolved: [],
      modelUsed: 'test-model',
    });
    const expandSiblingSubheadings = vi.fn().mockResolvedValue([
      {
        hsCode: '7318.15.00.20',
        description: 'Pernos hexagonales de acero',
        adValoremRate: 14,
        ivaRate: 16,
        unit: 'kg',
        customsFeeRate: 1,
        isBK: true,
        isBIT: false,
      },
    ]);
    const ports = createBasePorts({
      searchTariffCandidates: vi.fn().mockResolvedValue([
        {
          hsCode: '7318.15.00.90',
          description: 'Los demás tornillos',
          adValoremRate: 14,
          ivaRate: 16,
          unit: 'kg',
          score: 0.72,
        },
      ]),
      expandSiblingSubheadings,
      verifyHsCode: vi.fn().mockResolvedValue({
        hsCode: '7318.15.00.20',
        description: 'Pernos hexagonales de acero',
        adValoremRate: 14,
        ivaRate: 16,
        unit: 'kg',
        customsFeeRate: 1,
        isBK: true,
        isBIT: false,
      }),
      runRgiReasoning,
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L1', description: 'Pernos hexagonales acero inoxidable M10', originCountry: 'CN', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(expandSiblingSubheadings).toHaveBeenCalledWith('VE', ['731815']);
    const passed = runRgiReasoning.mock.calls[0]?.[0] as { candidates: TariffCandidateRecord[] };
    expect(passed.candidates.map((c) => c.hsCode)).toEqual(['7318.15.00.90', '7318.15.00.20']);
    const line = result.lines[0]!;
    expect(line.duties.customsFeeRate).toBe(1);
    expect(line.duties.customsFeeAmount).toBe(10);
    expect(line.duties.isBK).toBe(true);
    expect(line.flags.some((f) => f.title.includes('Bien de Capital (BK)'))).toBe(true);
    expect(line.flags.some((f) => f.title.includes('antidumping'))).toBe(true);
  });

  it('includes trade remedies on Tier 0 and Tier 1 hits for matching origin and HS chapter', async () => {
    const steelTariff: TariffCandidateRecord = {
      hsCode: '7208.10.00.00',
      description: 'Productos laminados planos de hierro o acero sin alear',
      adValoremRate: 14,
      ivaRate: 16,
      unit: 'kg',
      score: 0.95,
    };

    const tier0Ports = createBasePorts({
      findSkuPrecedent: vi.fn().mockResolvedValue({
        hsCode: '7208.10.00.00',
        officialDescription: steelTariff.description,
        confidencePct: 99,
        approvedByBroker: true,
      }),
      verifyHsCode: vi.fn().mockResolvedValue(steelTariff),
    });

    const tier0Result = await classifyInvoiceBatch(
      [{ lineId: 'L-T0', sku: 'ACERO-7208', description: 'Bobina acero CN', originCountry: 'CN', cifValue: 1000 }],
      tier0Ports,
      { tenantId: 't1', countryCode: 'VE' },
    );
    expect(tier0Result.lines[0]?.tierUsed).toBe('tier0_sku');
    expect(tier0Result.lines[0]?.flags.some((f) => f.title.includes('antidumping'))).toBe(true);

    const tier1Ports = createBasePorts({
      searchTariffCandidates: vi.fn().mockResolvedValue([steelTariff]),
      verifyHsCode: vi.fn().mockResolvedValue(steelTariff),
    });

    const tier1Result = await classifyInvoiceBatch(
      [{ lineId: 'L-T1', description: 'Bobina de acero laminado en caliente', originCountry: 'CN', cifValue: 1000 }],
      tier1Ports,
      { tenantId: 't1', countryCode: 'VE' },
    );
    expect(tier1Result.lines[0]?.tierUsed).toBe('tier1_fast');
    expect(tier1Result.lines[0]?.flags.some((f) => f.title.includes('antidumping'))).toBe(true);
  });

  it('preserves rgi.hsCode on unverified Tier 2 instead of mutating it to topCandidate.hsCode', async () => {
    const ports = createBasePorts({
      searchTariffCandidates: vi.fn().mockResolvedValue([
        { ...LAPTOP_TARIFF, hsCode: '8471.30.12.00', score: 0.72 },
      ]),
      verifyHsCode: vi.fn().mockResolvedValue(null),
      runRgiReasoning: vi.fn().mockResolvedValue({
        hsCode: '8471.30.90.90',
        confidenceLevel: 'Alto',
        confidencePct: 91,
        confidenceReason: 'RGI 1 y 6 hacia 8471.30.90.90',
        rgiSteps: [{ rule: 'RGI 6', note: 'Subheading', items: ['laptop'], conclusion: '8471.30.90.90' }],
        alternatives: [],
        rejected: [],
        flags: [],
        unresolved: [],
        modelUsed: 'reasoning-model',
      }),
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L-UNV', description: 'Laptop computer 14 inch', originCountry: 'CN', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(result.lines[0]?.hsCode).toBe('8471.30.90.90');
    expect(result.lines[0]?.verifiedAgainstDb).toBe(false);
    expect(result.lines[0]?.confidenceLevel).toBe('Bajo');
    expect(result.lines[0]?.confidencePct).toBeLessThanOrEqual(35);
    expect(result.lines[0]?.flags.some((f) => f.title.includes('no verificado'))).toBe(true);
    expect(result.lines[0]?.unresolved.some((u) => u.item.includes('8471.30.90.90'))).toBe(true);
  });

  it('retries RGI reasoning once with correction feedback when LLM invents an unverified code and snaps to verified retry', async () => {
    const verifyHsCode = vi.fn(async (_cc: string, code: string) =>
      code.replace(/\D/g, '') === '8471309090' ? LAPTOP_TARIFF : null,
    );
    const runRgiReasoning = vi
      .fn()
      .mockResolvedValueOnce({
        hsCode: '8471.30.99.99',
        confidenceLevel: 'Alto',
        confidencePct: 92,
        confidenceReason: 'Invented code',
        rgiSteps: [],
        alternatives: [
          {
            code: '8471.30.88.88',
            desc: 'Invented alt',
            confLevel: 'medio',
            confPct: 50,
            whyApply: 'test',
            whyNot: 'test',
          },
        ],
        rejected: [],
        flags: [],
        unresolved: [],
        modelUsed: 'reasoning-model',
      })
      .mockResolvedValueOnce({
        hsCode: '8471.30.90.90',
        confidenceLevel: 'Alto',
        confidencePct: 90,
        confidenceReason: 'Corrected to official candidate 8471.30.90.90',
        rgiSteps: [],
        alternatives: [
          {
            code: '8471.30.88.88',
            desc: 'Invented alt',
            confLevel: 'medio',
            confPct: 50,
            whyApply: 'test',
            whyNot: 'test',
          },
        ],
        rejected: [],
        flags: [],
        unresolved: [],
        modelUsed: 'reasoning-model',
      });

    const ports = createBasePorts({
      searchTariffCandidates: vi.fn().mockResolvedValue([LAPTOP_TARIFF]),
      verifyHsCode,
      runRgiReasoning,
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L-RETRY', description: 'Laptop computer 14 inch 16GB RAM', originCountry: 'CN', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(runRgiReasoning).toHaveBeenCalledTimes(2);
    expect(runRgiReasoning.mock.calls[1]?.[0]?.correctionFeedback).toContain('8471.30.99.99');
    expect(result.lines[0]?.hsCode).toBe('8471.30.90.90');
    expect(result.lines[0]?.verifiedAgainstDb).toBe(true);
    expect(result.lines[0]?.alternatives).toEqual([]);
  });

  it('keeps tokenUsage only on representative line and strips it from duplicate clones', async () => {
    const ports = createBasePorts({
      runRgiReasoning: vi.fn().mockResolvedValue({
        hsCode: '8471.30.90.90',
        confidenceLevel: 'Alto',
        confidencePct: 95,
        confidenceReason: 'Verified',
        rgiSteps: [],
        alternatives: [],
        rejected: [],
        flags: [],
        unresolved: [],
        modelUsed: 'test-model',
        tokenUsage: { inputTokens: 1500, outputTokens: 350 },
      }),
    });

    const result = await classifyInvoiceBatch(
      [
        { lineId: 'L1', sku: 'SKU-DUP', description: 'Laptop 14', originCountry: 'CN', cifValue: 1000 },
        { lineId: 'L2', sku: 'SKU-DUP', description: 'Laptop 14', originCountry: 'CN', cifValue: 2000 },
        { lineId: 'L3', sku: 'SKU-DUP', description: 'Laptop 14', originCountry: 'CN', cifValue: 3000 },
      ],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(result.lines[0]?.tokenUsage).toEqual({ inputTokens: 1500, outputTokens: 350 });
    expect(result.lines[1]?.tokenUsage).toBeUndefined();
    expect(result.lines[2]?.tokenUsage).toBeUndefined();
  });

  it('runs SKU lookup and hybrid retrieval concurrently and skips redundant web grounding when specs are already attached', async () => {
    let skuPending = true;
    let bothConcurrent = false;
    const findSkuPrecedent = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      skuPending = false;
      return null;
    });
    const searchTariffCandidates = vi.fn(async () => {
      if (skuPending) bothConcurrent = true;
      return [LAPTOP_TARIFF];
    });
    const fetchWebSpecs = vi.fn().mockResolvedValue('extra web specs');
    const ports = createBasePorts({
      findSkuPrecedent,
      searchTariffCandidates,
      fetchWebSpecs,
    });

    await classifyInvoiceBatch(
      [
        {
          lineId: 'L-CONC',
          description: 'Compresor RTF-100\n[Adjunto: factura.pdf]\n75 kW 8 bar tornillo',
          originCountry: 'CN',
          cifValue: 1000,
        },
      ],
      ports,
      { tenantId: 't1', countryCode: 'VE', deepMode: false },
    );

    expect(bothConcurrent).toBe(true);
    expect(fetchWebSpecs).not.toHaveBeenCalled();
  });

  it('builds deterministic merceologicalSheet on ClassificationLinePayload from RGI merceologicalAttributes', async () => {
    const ports = createBasePorts({
      runRgiReasoning: vi.fn().mockResolvedValue({
        hsCode: '8471.30.90.90',
        confidenceLevel: 'Alto',
        confidencePct: 92,
        confidenceReason: 'Laptop verificada',
        rgiSteps: [],
        alternatives: [],
        rejected: [],
        flags: [],
        unresolved: [],
        merceologicalAttributes: {
          naturaleza_materia: { value: 'Aluminio y electrónica', provenance: 'user_input' },
          funcion_uso: { value: 'Procesamiento automático de datos portátil', provenance: 'user_input' },
          principio_funcionamiento: { value: 'Electrónico digital con batería', provenance: 'inferred' },
          especificaciones_tecnicas: { value: '14.2", 16GB RAM, 1.55 kg', provenance: 'user_input' },
        },
        modelUsed: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
      }),
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L-MERC', description: 'MacBook Pro 14 M3', originCountry: 'CN', cifValue: 1500 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    const sheet = result.lines[0]?.merceologicalSheet;
    expect(sheet).toBeDefined();
    expect(sheet?.attributes.find((a) => a.key === 'funcion_uso')?.value).toBe(
      'Procesamiento automático de datos portátil',
    );
    expect(sheet?.attributes.find((a) => a.key === 'principio_funcionamiento')?.provenance).toBe('inferred');
    expect(sheet?.confidenceBreakdown.finalScore).toBeGreaterThan(50);
  });

  it('invokes rewriteQueryForTariff when initial retrieval has low score and merges SA-rewritten candidates', async () => {
    const noisyCandidate: TariffCandidateRecord = {
      hsCode: '6004.10.94.00',
      description: 'Tejidos de punto',
      adValoremRate: 20,
      ivaRate: 16,
      unit: 'u',
      score: 0.45,
    };
    const routerCandidate: TariffCandidateRecord = {
      hsCode: '8517.62.77.00',
      description: 'Aparatos de telecomunicación inalámbrica',
      adValoremRate: 12,
      ivaRate: 16,
      unit: 'u',
      score: 0.78,
    };
    const searchTariffCandidates = vi
      .fn()
      .mockResolvedValueOnce([noisyCandidate])
      .mockResolvedValueOnce([routerCandidate]);
    const rewriteQueryForTariff = vi.fn().mockResolvedValue({
      saDescription: 'Aparatos de transmisión inalámbrica de datos',
      candidateHeadings4: ['8517'],
      saTerms: ['aparatos', 'transmision', 'datos'],
    });

    const ports = createBasePorts({
      searchTariffCandidates,
      rewriteQueryForTariff,
      verifyHsCode: vi.fn().mockResolvedValue(routerCandidate),
      runRgiReasoning: vi.fn().mockResolvedValue({
        hsCode: '8517.62.77.00',
        confidenceLevel: 'Alto',
        confidencePct: 90,
        confidenceReason: 'Punto de acceso Wi-Fi en 8517.62.77.00',
        rgiSteps: [],
        alternatives: [],
        rejected: [],
        flags: [],
        unresolved: [],
        modelUsed: 'reasoning-model',
      }),
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L-BRAND', description: 'Punto de acceso Ubiquiti UniFi U6-Pro Wi-Fi 6 PoE', originCountry: 'CN', cifValue: 200 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(rewriteQueryForTariff).toHaveBeenCalledTimes(1);
    expect(searchTariffCandidates).toHaveBeenCalledTimes(2);
    expect(result.lines[0]?.hsCode).toBe('8517.62.77.00');
  });

  it('falls back to the initial unverified RGI triple if closed-world retry or retry verification fails', async () => {
    const candidate: TariffCandidateRecord = {
      hsCode: '8471.30.90.90',
      description: 'Computadoras portátiles',
      adValoremRate: 16,
      ivaRate: 16,
      unit: 'u',
      score: 0.78,
    };
    const runRgiReasoning = vi
      .fn()
      .mockResolvedValueOnce({
        hsCode: '9999.99.99.99',
        confidenceLevel: 'Alto',
        confidencePct: 90,
        confidenceReason: 'Código propuesto fuera del arancel',
        rgiSteps: [],
        alternatives: [],
        rejected: [],
        flags: [],
        unresolved: [],
        modelUsed: 'reasoning-model',
      })
      .mockRejectedValueOnce(new Error('retry LLM timeout'));

    const ports = createBasePorts({
      searchTariffCandidates: vi.fn().mockResolvedValue([candidate]),
      verifyHsCode: vi.fn().mockResolvedValue(null),
      runRgiReasoning,
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L-RETRY-FAIL', description: 'Laptop 14 pulgadas aluminio', originCountry: 'CN', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(runRgiReasoning).toHaveBeenCalledTimes(2);
    expect(result.lines[0]?.hsCode).toBe('9999.99.99.99');
    expect(result.lines[0]?.verifiedAgainstDb).toBe(false);
  });

  it('falls back to original candidates when query-rewrite rescue retrieval fails', async () => {
    const searchTariffCandidates = vi
      .fn()
      .mockResolvedValueOnce([{ ...LAPTOP_TARIFF, score: 0.45 }])
      .mockRejectedValueOnce(new Error('FTS transient failure'));
    const rewriteQueryForTariff = vi.fn().mockResolvedValue({
      saDescription: 'Máquina automática para tratamiento de datos',
      candidateHeadings4: ['8471'],
      saTerms: ['computadora', 'portatil'],
    });
    const ports = createBasePorts({
      searchTariffCandidates,
      rewriteQueryForTariff,
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L-RESCUE-ERR', description: 'MacBook Pro 14 M3 aluminum', originCountry: 'CN', cifValue: 1200 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    expect(rewriteQueryForTariff).toHaveBeenCalledTimes(1);
    expect(result.lines[0]?.hsCode).toBe('8471.30.90.90');
    expect(result.lines[0]?.verifiedAgainstDb).toBe(true);
  });

  it('includes all retry candidates (beyond 12, up to 36) in allowedCodes feedback so sibling codes remain selectable', async () => {
    const twentyCandidates: TariffCandidateRecord[] = Array.from({ length: 20 }, (_, i) => ({
      hsCode: `8471.30.10.${String(10 + i).padStart(2, '0')}`,
      description: `Candidate ${i}`,
      adValoremRate: 16,
      ivaRate: 16,
      unit: 'u',
      score: 0.7 - i * 0.01,
    }));
    const targetSibling = twentyCandidates[19]!;
    const verifyHsCode = vi.fn(async (_cc: string, code: string) =>
      code.replace(/\D/g, '') === targetSibling.hsCode.replace(/\D/g, '') ? targetSibling : null,
    );
    const runRgiReasoning = vi
      .fn()
      .mockResolvedValueOnce({
        hsCode: '8471.30.99.99',
        confidenceLevel: 'Alto',
        confidencePct: 90,
        confidenceReason: 'Initial unverified code',
        rgiSteps: [],
        alternatives: [],
        rejected: [],
        flags: [],
        unresolved: [],
        modelUsed: 'reasoning-model',
      })
      .mockResolvedValueOnce({
        hsCode: targetSibling.hsCode,
        confidenceLevel: 'Alto',
        confidencePct: 88,
        confidenceReason: 'Selected sibling from retry allowed list',
        rgiSteps: [],
        alternatives: [],
        rejected: [],
        flags: [],
        unresolved: [],
        modelUsed: 'reasoning-model',
      });

    const ports = createBasePorts({
      searchTariffCandidates: vi.fn().mockResolvedValue(twentyCandidates),
      verifyHsCode,
      runRgiReasoning,
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L-RETRY-20', description: 'Laptop computer 14 inch 16GB RAM', originCountry: 'CN', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    const retryCall = runRgiReasoning.mock.calls[1]?.[0] as {
      candidates: TariffCandidateRecord[];
      correctionFeedback?: string;
    };
    expect(retryCall.candidates).toHaveLength(20);
    expect(retryCall.correctionFeedback).toContain(targetSibling.hsCode);
    expect(result.lines[0]?.hsCode).toBe(targetSibling.hsCode);
    expect(result.lines[0]?.verifiedAgainstDb).toBe(true);
  });

  it('halts ambiguous "Tornillos M10x50" before Tier 1 even when fetchWebSpecs is enabled, emitting pending_merceology and options', async () => {
    const fastenerCandidate: TariffCandidateRecord = {
      hsCode: '7318.15.00.90',
      description: 'Los demás tornillos y pernos de fundición, hierro o acero',
      adValoremRate: 15,
      ivaRate: 16,
      unit: 'kg',
      score: 0.96,
    };
    const fetchWebSpecs = vi.fn().mockResolvedValue('Acero inoxidable ISO 4017');
    const ports = createBasePorts({
      fetchWebSpecs,
      searchTariffCandidates: vi.fn().mockResolvedValue([fastenerCandidate]),
      verifyHsCode: vi.fn().mockResolvedValue(fastenerCandidate),
    });

    const result = await classifyInvoiceBatch(
      [{ lineId: 'L-SCREW', description: 'Tornillos M10x50', originCountry: 'CN', cifValue: 500 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    const line = result.lines[0];
    expect(line?.tierUsed).toBe('pending_merceology');
    expect(line?.merceologyGate?.status).toBe('NEEDS_MERCEOLOGY_HITL');
    expect(line?.merceologyGate?.questions?.[0]?.options?.length).toBeGreaterThanOrEqual(2);
    expect(result.stats.blockedByPreGate).toBe(0);
    expect(result.stats.pendingMerceology).toBe(1);
    expect(result.stats.tier1Hits).toBe(0);
    expect(fetchWebSpecs).not.toHaveBeenCalled();
    expect(ports.runRgiReasoning).not.toHaveBeenCalled();
  });

  it('skips internal re-deduplication when options.skipDedup is enabled for pre-deduplicated chunks', async () => {
    const runRgiReasoning = vi.fn().mockResolvedValue({
      hsCode: '8471.30.90.90',
      confidenceLevel: 'Alto',
      confidencePct: 93,
      confidenceReason: 'Verified',
      rgiSteps: [],
      alternatives: [],
      rejected: [],
      flags: [],
      unresolved: [],
      modelUsed: 'reasoning-model',
    });
    const ports = createBasePorts({ runRgiReasoning });
    const items = [
      { lineId: 'L1', description: 'Servidor Rack 2U Xeon 64GB RAM', originCountry: 'CN', cifValue: 1000 },
      { lineId: 'L2', description: 'Servidor Rack 2U Xeon 64GB RAM', originCountry: 'CN', cifValue: 2000 },
    ];

    const result = await classifyInvoiceBatch(items, ports, {
      tenantId: 't1',
      countryCode: 'VE',
      skipDedup: true,
    });

    expect(result.stats.uniqueItems).toBe(2);
    expect(runRgiReasoning).toHaveBeenCalledTimes(2);
  });

  it('clamps Tier 1 confidencePct to 100 after SA boost and runs NTM + fiscal enrichment on Tier 0 and Tier 1', async () => {
    const decisionProvider: DecisionProvider = {
      name: 'typesafe-jev',
      classifyChoice: vi.fn(),
      classifyMultiChoice: vi.fn().mockResolvedValue({
        compliance: { choice: 'allowed', confidence: 0.99 },
        groundingNeed: { choice: 'skip', confidence: 0.95 },
        rgiComplexity: { choice: 'simple_direct', confidence: 0.95 },
        merceologySufficiency: { choice: 'sufficient_for_rgi', confidence: 0.96 },
        saSectionHint: { choice: 'machinery_84_85', confidence: 0.95 },
        likelyOgaDomain: { choice: 'none', confidence: 0.99 },
      }),
    };
    const highScoreCandidate: TariffCandidateRecord = {
      ...LAPTOP_TARIFF,
      score: 0.98,
      permits: ['RL-5 (MPPS (Salud)): Permiso Sanitario'],
      legalRegime: 'RL-5 solo uso humano',
    };
    const evaluateNtmPermits = vi.fn().mockResolvedValue([
      {
        code: 'RL-5',
        applicability: 'conditional_exempt',
        rationale: 'Uso industrial excluido.',
        preShipmentAction: 'Declarar uso industrial.',
      },
    ]);
    const ports = createBasePorts({
      decisionProvider,
      evaluateNtmPermits,
      searchTariffCandidates: vi.fn().mockResolvedValue([highScoreCandidate]),
      verifyHsCode: vi.fn().mockResolvedValue(highScoreCandidate),
    });

    const tier1Result = await classifyInvoiceBatch(
      [{ lineId: 'L-T1', description: 'Servidor industrial 2U Xeon 64GB RAM', originCountry: 'BR', cifValue: 1000 }],
      ports,
      { tenantId: 't1', countryCode: 'VE' },
    );

    const line1 = tier1Result.lines[0];
    expect(line1?.tierUsed).toBe('tier1_fast');
    expect(line1?.confidencePct).toBe(100);
    expect(line1?.fiscalProposals?.[0]?.kind).toBe('trade_agreement');
    expect(line1?.ntmRequirements?.[0]?.applicability).toBe('conditional_exempt');
    expect(line1?.flags.some((f) => /^OGA Permit:/i.test(f.title))).toBe(false);

    const tier0Ports = createBasePorts({
      decisionProvider,
      findSkuPrecedent: vi.fn().mockResolvedValue({
        hsCode: '8471.30.90.90',
        officialDescription: LAPTOP_TARIFF.description,
        confidencePct: 99,
        approvedByBroker: true,
      }),
      verifyHsCode: vi.fn().mockResolvedValue(LAPTOP_TARIFF),
    });
    const tier0Result = await classifyInvoiceBatch(
      [{ lineId: 'L-T0', sku: 'SRV-2U', description: 'Servidor industrial 2U', originCountry: 'BR', cifValue: 1000 }],
      tier0Ports,
      { tenantId: 't1', countryCode: 'VE' },
    );
    expect(tier0Result.lines[0]?.tierUsed).toBe('tier0_sku');
    expect(tier0Result.lines[0]?.fiscalProposals?.[0]?.kind).toBe('trade_agreement');
  });
});
