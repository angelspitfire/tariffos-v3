import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';

const DEFAULT_CONCURRENCY = 1;
const DEFAULT_PACE_MS = 4_000;
const STRICT_INT_PATTERN = /^-?\d+$/;

const GoldenCaseSchema = z.object({
  id: z.string(),
  block: z.string().optional(),
  expectedBehavior: z.enum(['classify', 'clarify']).optional(),
  query: z.string(),
  expectedHs4: z.string().nullable(),
  expectedHs6: z.string().nullable(),
  expectedHs10: z.string().nullable(),
  acceptableHs10: z.array(z.string()).optional(),
  missingCriticalParams: z.array(z.string()).optional(),
  notes: z.string().optional(),
});
const GoldenCaseFileSchema = z.array(GoldenCaseSchema);

export type EvalProviderFlag = 'default' | 'openrouter-free';
export type EvalSuiteFlag = 'all' | 'commercial' | 'traps';

export interface EvalCliFlags {
  suite: EvalSuiteFlag;
  retrievalOnly: boolean;
  jsonOutput: boolean;
  limit?: number;
  ids?: string[];
  countryCode: string;
  datasetPath: string;
  concurrency: number;
  paceMs: number;
  provider: EvalProviderFlag;
  fallbackOpenRouter: boolean;
}

function parseIntFlag(argv: string[], name: string, minValue: number): number | undefined {
  const idx = argv.indexOf(name);
  if (idx < 0) return undefined;
  const raw = argv[idx + 1];
  if (!raw || !STRICT_INT_PATTERN.test(raw)) {
    throw new Error(`Invalid integer for ${name}: ${raw ?? '<missing>'}`);
  }
  const parsed = Number.parseInt(raw, 10);
  if (parsed < minValue) {
    throw new Error(`Flag ${name} must be >= ${minValue} (got ${parsed})`);
  }
  return parsed;
}

function parseStringFlag(argv: string[], name: string, fallback: string): string {
  const eqPrefix = `${name}=`;
  const eqMatch = argv.find((a) => a.startsWith(eqPrefix));
  if (eqMatch) {
    const val = eqMatch.slice(eqPrefix.length).trim();
    if (!val) throw new Error(`Missing value for flag ${name}`);
    return val;
  }
  const idx = argv.indexOf(name);
  if (idx < 0) return fallback;
  const val = argv[idx + 1]?.trim();
  if (!val || val.startsWith('--')) {
    throw new Error(`Missing value for flag ${name}`);
  }
  return val;
}

export function parseEvalFlags(argv: string[]): EvalCliFlags {
  const rawSuite = parseStringFlag(argv, '--suite', 'commercial');
  if (rawSuite !== 'all' && rawSuite !== 'commercial' && rawSuite !== 'traps') {
    throw new Error(`Invalid --suite: ${rawSuite} (expected all | commercial | traps)`);
  }
  const rawProvider = parseStringFlag(argv, '--provider', 'default');
  if (rawProvider !== 'default' && rawProvider !== 'openrouter-free') {
    throw new Error(`Invalid --provider: ${rawProvider} (expected default | openrouter-free)`);
  }
  const rawIds = parseStringFlag(argv, '--ids', '');
  const ids = rawIds
    ? rawIds
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    : undefined;
  return {
    suite: rawSuite,
    retrievalOnly: argv.includes('--retrieval-only') || !argv.includes('--full'),
    jsonOutput: argv.includes('--json'),
    limit: parseIntFlag(argv, '--limit', 1),
    ...(ids && ids.length > 0 ? { ids } : {}),
    countryCode: parseStringFlag(argv, '--country', 'VE'),
    datasetPath: parseStringFlag(argv, '--dataset', 'scripts/eval/ve-golden-set.json'),
    concurrency: parseIntFlag(argv, '--concurrency', 1) ?? DEFAULT_CONCURRENCY,
    paceMs: parseIntFlag(argv, '--pace-ms', 0) ?? DEFAULT_PACE_MS,
    provider: rawProvider,
    fallbackOpenRouter: !argv.includes('--no-fallback'),
  };
}

export function loadEvalGoldenSet(datasetArg: string, limit?: number, ids?: readonly string[]) {
  const parsed = GoldenCaseFileSchema.parse(
    JSON.parse(fs.readFileSync(path.resolve(process.cwd(), datasetArg), 'utf8')),
  );
  const idSet = ids && ids.length > 0 ? new Set(ids) : null;
  const filtered = idSet ? parsed.filter((c) => idSet.has(c.id)) : parsed;
  return { totalCasesInFile: parsed.length, cases: limit ? filtered.slice(0, limit) : filtered };
}
