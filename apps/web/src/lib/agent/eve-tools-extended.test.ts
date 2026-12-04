import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { A2UICalculatorComponentSchema, A2UIEnvelopeSchema } from '@tariffos/shared-types';
import calculateDutiesTool from '../../../../../agent/tools/calculate_duties';
import requestClarificationTool, {
  executeRequestTechnicalClarification,
  RequestTechnicalClarificationInputSchema,
} from '../../../../../agent/tools/request_technical_clarification';
import analyzeManifestTool, {
  AnalyzeInvoiceManifestInputSchema,
  executeAnalyzeInvoiceManifest,
} from '../../../../../agent/tools/analyze_invoice_manifest';
import classifyItemTool, {
  ClassifyItemInputSchema,
  executeClassifyItem,
  formatProgressPhase,
} from '../../../../../agent/tools/classify_item';

const REPO_ROOT = resolve(__dirname, '../../../../..');

describe('Eve instructions & modular skills on disk', () => {
  it('defines conversational multi-turn rules in agent/instructions.md without unnecessary tool calls', () => {
    const instructions = readFileSync(resolve(REPO_ROOT, 'agent/instructions.md'), 'utf8');
    expect(instructions).toContain('Haforis');
    expect(instructions).not.toMatch(/Cero preámbulos/i);
    expect(instructions).toMatch(/saludos|conceptuales/i);
    expect(instructions).toMatch(/sin invocar herramientas innecesarias/i);
    expect(instructions).toMatch(/socrátic|1–2 preguntas|1 o 2 preguntas/i);
    expect(instructions).toMatch(/always_review|draft_ai|needs_details/);
    expect(instructions).toMatch(/sin repetir.*código|sin muros de texto|1 frase breve/i);
    expect(instructions).toMatch(/prohibido escribir preguntas numeradas/i);
    expect(instructions).toMatch(/el modo de aprobación/i);
    expect(instructions).toMatch(/no repitas la tabla del lote/i);
    expect(instructions).toContain('ve-rgi-classification');
    expect(instructions).toContain('cif-duty-liquidation');
    expect(instructions).toContain('chat-manifest-analysis');
    expect(instructions).toContain('oga-compliance-review');
  });

  it('ships four modular packaged skills with valid frontmatter descriptions', () => {
    const expectedSkills = [
      've-rgi-classification',
      'cif-duty-liquidation',
      'chat-manifest-analysis',
      'oga-compliance-review',
    ];

    for (const skill of expectedSkills) {
      const skillPath = resolve(REPO_ROOT, 'agent/skills', skill, 'SKILL.md');
      expect(existsSync(skillPath)).toBe(true);
      const raw = readFileSync(skillPath, 'utf8');
      expect(raw).toMatch(/^---\n[\s\S]*?description:\s*.+\n[\s\S]*?---/);
    }
  });
});

describe('Eve request_technical_clarification tool (HITL)', () => {
  it('ends the turn cleanly and builds a schema-valid questionnaire A2UIEnvelope', async () => {
    expect((requestClarificationTool as { endsTurn?: boolean }).endsTurn).toBe(true);

    const parsed = RequestTechnicalClarificationInputSchema.parse({
      message: 'Para ubicar la subpartida en 85.01 confirma potencia y fases del motor:',
      title: 'Especificaciones del motor eléctrico',
      mode: 'questionnaire',
      questions: [
        {
          id: 'fases',
          label: 'Tipo de corriente / fases',
          fieldType: 'select',
          options: ['Monofásico AC', 'Trifásico AC', 'Corriente continua DC'],
        },
        {
          id: 'potencia',
          label: 'Potencia nominal',
          fieldType: 'number',
          unit: 'kW',
          placeholder: 'Ej. 5.5',
        },
      ],
    });

    const parsedDefault = RequestTechnicalClarificationInputSchema.parse({
      message: 'Cuéntame si el motor es monofásico o trifásico.',
    });
    expect(parsedDefault.title).toBe('Afinemos un par de detalles');
    const emptyFormResult = await executeRequestTechnicalClarification(parsedDefault);
    expect(emptyFormResult.envelope.inlineComponents).toEqual([]);

    const result = await executeRequestTechnicalClarification(parsed);
    expect(result.status).toBe('needs_input');

    const envelope = A2UIEnvelopeSchema.parse(result.envelope);
    expect(envelope.workflowState).toBe('needs_input');
    expect(envelope.classificationStatus).toBe('needs_details');
    expect(envelope.inlineComponents[0]?.type).toBe('questionnaire');
  });

  it('builds a schema-valid disambiguation A2UIEnvelope with numbered 1-click options', async () => {
    const parsed = RequestTechnicalClarificationInputSchema.parse({
      message: 'Detecté dos posibles configuraciones para este dispositivo:',
      title: '¿Cuál describe mejor el producto?',
      mode: 'disambiguation',
      options: [
        {
          id: 'opt-watch',
          label: 'Smartwatch multifunción (GPS, apps, sensores)',
          technicalDetail: 'Clasifica como demás relojes eléctricos en 9102.19.00.00.',
          suggestedHsHint: '9102.19.00.00',
        },
        {
          id: 'opt-band',
          label: 'Indicador optoelectrónico solamente',
          technicalDetail: 'Solo muestra hora/datos básicos sin funciones inteligentes.',
          suggestedHsHint: '9102.12.10.00',
        },
      ],
    });

    const result = await executeRequestTechnicalClarification(parsed);
    const envelope = A2UIEnvelopeSchema.parse(result.envelope);
    expect(envelope.classificationStatus).toBe('needs_disambiguation');
    expect(envelope.inlineComponents[0]?.type).toBe('disambiguation');
  });

  it('builds a schema-valid editable merceological_sheet A2UIEnvelope in confirm_specs mode', async () => {
    const parsed = RequestTechnicalClarificationInputSchema.parse({
      message: 'Encontré estas especificaciones del MacBook Pro 14". Confirma o edita antes de clasificar:',
      title: 'Confirmar supuestos — MacBook Pro 14"',
      mode: 'confirm_specs',
      productName: 'MacBook Pro 14" M4 Pro',
      brandModel: 'Apple MacBook Pro 14"',
      webSearchUsed: true,
      specs: [
        {
          key: 'funcion_uso',
          label: 'Función / uso',
          value: 'Computador portátil de tratamiento automático de datos',
          source: 'web_search',
          critical: true,
        },
        {
          key: 'especificaciones_tecnicas',
          label: 'Especificaciones clave',
          value: 'Peso 1.6 kg (<= 10 kg), CPU + teclado + pantalla 14.2", batería interna',
          source: 'web_search',
          critical: true,
        },
        {
          key: 'presentacion',
          label: 'Origen y presentación',
          value: '',
          source: 'missing',
          critical: true,
          placeholder: 'Ej. China, caja sellada nueva',
        },
      ],
    });

    const result = await executeRequestTechnicalClarification(parsed);
    expect(result.status).toBe('needs_input');
    expect(result.mode).toBe('confirm_specs');

    const envelope = A2UIEnvelopeSchema.parse(result.envelope);
    expect(envelope.workflowState).toBe('needs_input');
    expect(envelope.classificationStatus).toBe('needs_details');
    expect(envelope.canvasComponents).toEqual([]);
    const sheetComp = envelope.inlineComponents[0];
    expect(sheetComp?.type).toBe('merceological_sheet');
    if (sheetComp?.type === 'merceological_sheet') {
      expect(sheetComp.mode).toBe('hitl_validation');
      expect(sheetComp.sheet.productName).toBe('MacBook Pro 14" M4 Pro');
      expect(sheetComp.sheet.webSearchTriggered).toBe(true);
      expect(sheetComp.sheet.missingCriticalKeys).toEqual(['presentacion']);
      expect(sheetComp.sheet.confirmedByUser).toBe(false);
    }
  });
});

describe('Eve analyze_invoice_manifest tool (streaming without polling)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('enforces 2 to 25 item bounds on input schema', () => {
    expect(
      AnalyzeInvoiceManifestInputSchema.safeParse({
        items: [{ description: 'Solo un ítem' }],
      }).success,
    ).toBe(false);

    expect(
      AnalyzeInvoiceManifestInputSchema.safeParse({
        items: Array.from({ length: 26 }, (_, idx) => ({ description: `Item ${idx + 1}` })),
      }).success,
    ).toBe(false);
  });

  it('streams preliminary progress and yields a validated batch_manifest A2UIEnvelope', async () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');

    const input = AnalyzeInvoiceManifestInputSchema.parse({
      documentReference: 'FAC-2026-019',
      countryCode: 'VE',
      items: [
        { sku: 'INV-5K', description: 'Inversor solar híbrido 5kW 48V MPPT', originCountry: 'CN', cifValue: 1200 },
        { sku: 'PAN-550', description: 'Panel solar monocristalino 550W', originCountry: 'CN', cifValue: 2200 },
      ],
    });

    const snapshots: Array<Record<string, unknown>> = [];
    for await (const snap of executeAnalyzeInvoiceManifest(input, {
      auth: { current: { principalId: 'local', authenticator: 'local-dev' } },
    })) {
      snapshots.push(snap as unknown as Record<string, unknown>);
    }

    expect(snapshots.length).toBeGreaterThanOrEqual(2);
    expect(snapshots[0]?.envelope).toBeNull();

    const finalSnap = snapshots[snapshots.length - 1];
    expect(finalSnap?.totalItems).toBe(2);
    const envelope = A2UIEnvelopeSchema.parse(finalSnap?.envelope);
    expect(envelope.canvasComponents.some((c) => c.type === 'batch_manifest')).toBe(true);
    expect(envelope.inlineComponents.some((c) => c.type === 'document_summary')).toBe(true);
    expect(analyzeManifestTool.description).toMatch(/2 to 25|manifest/i);

    const toModelOutput = (
      analyzeManifestTool as unknown as {
        toModelOutput?: (output: unknown) => { type: string; value: Record<string, unknown> };
      }
    ).toModelOutput;
    const serialized = toModelOutput?.(finalSnap);
    expect(serialized?.type).toBe('json');
    expect(serialized?.value).toMatchObject({ uiCanvasShown: true, totalItems: 2 });
    const serializedLines = serialized?.value.lines as Array<Record<string, unknown>>;
    expect(serializedLines[0]).toHaveProperty('alternativesCount');
    expect(serializedLines[0]).toHaveProperty('confidenceLevel');
  });
});

describe('Eve calculate_duties tool calculatorComponent output', () => {
  it('returns both customsValue breakdown and a validated A2UICalculatorComponent', async () => {
    const out = await (
      calculateDutiesTool as unknown as {
        execute: (input: Record<string, unknown>) => Promise<Record<string, unknown>>;
      }
    ).execute({
      jurisdictionId: 've-seniat',
      hsCode: '8471.30.90.90',
      originCode: 'CN',
      incoterm: 'FOB',
      invoiceAmount: 2000,
      originChargesAmount: 0,
      freightAmount: 150,
      insuranceAmount: 50,
      baseAdValoremPercent: 16,
      vatPercent: 16,
      customsFeePercent: 1,
      exchangeRate: 45,
      applyExemption: false,
      hasCertificateOfOrigin: false,
      applyAntidumping: false,
      antidumpingPercent: 0,
    });

    expect(out.customsValue).toBe(2200);
    const calc = A2UICalculatorComponentSchema.parse(out.calculatorComponent);
    expect(calc.hsCode).toBe('8471.30.90.90');
    expect(calc.suggestedExchangeRate).toBe(45);
    expect(out.rateSource).toBe('input');
  });

  it('requires jurisdictionId in inputSchema instead of defaulting to ve-seniat', () => {
    const schema = (
      calculateDutiesTool as unknown as {
        inputSchema: { safeParse: (input: unknown) => { success: boolean } };
      }
    ).inputSchema;

    expect(
      schema.safeParse({
        hsCode: '8471.30.90.90',
        invoiceAmount: 1000,
        baseAdValoremPercent: 16,
      }).success,
    ).toBe(false);

    expect(
      schema.safeParse({
        jurisdictionId: '   ',
        hsCode: '8471.30.90.90',
        invoiceAmount: 1000,
        baseAdValoremPercent: 16,
      }).success,
    ).toBe(false);

    expect(
      schema.safeParse({
        jurisdictionId: 'co-dian',
        hsCode: '8471.30.90.90',
        invoiceAmount: 1000,
        baseAdValoremPercent: 16,
      }).success,
    ).toBe(true);
  });
});

describe('Eve classify_item streaming progress and non-default origin', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults originCountry to empty string instead of CN and streams preliminary phases before final envelope', async () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');

    const parsed = ClassifyItemInputSchema.parse({
      description: 'Café arábica tostado y molido 500g',
    });
    expect(parsed.originCountry).toBe('');

    const snapshots: Array<Record<string, unknown>> = [];
    for await (const snap of executeClassifyItem(parsed, {
      auth: { current: { principalId: 'local', authenticator: 'local-dev' } },
    })) {
      snapshots.push(snap as unknown as Record<string, unknown>);
    }

    expect(snapshots.length).toBeGreaterThanOrEqual(2);
    expect(snapshots[0]?.envelope).toBeNull();
    expect(typeof snapshots[0]?.phase).toBe('string');

    const finalSnap = snapshots[snapshots.length - 1];
    expect(finalSnap?.line).toBeTruthy();
    expect(A2UIEnvelopeSchema.parse(finalSnap?.envelope).inlineComponents[0]?.type).toBe('verdict');
    expect((classifyItemTool as unknown as { label?: { delta?: unknown } }).label?.delta).toBeTypeOf('function');
    expect(formatProgressPhase({ stage: 'verifying_tariff', label: 'raw', progressPct: 90 })).toBe(
      'Verificando código y recaudos oficiales…',
    );

    const toModelOutput = (
      classifyItemTool as unknown as {
        toModelOutput?: (output: unknown) => { type: string; value: Record<string, unknown> };
      }
    ).toModelOutput;
    expect(toModelOutput).toBeTypeOf('function');
    const serialized = toModelOutput?.(finalSnap);
    expect(serialized?.type).toBe('json');
    expect(serialized?.value).toMatchObject({ uiCardShown: true });
    expect(serialized?.value).not.toHaveProperty('reviewStatus');
  });
});
