import type { ScannerFindingCode, ScannerRow, ScannerSourceFormat } from './types';

const MAX_SCANNER_ROWS = 2_000;
const SHOPIFY_SIGNATURE_HEADERS = ['handle', 'variant sku', 'cost per item', 'country/region of origin'];

function normalizeHeader(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function detectDelimiter(headerLine: string): ',' | ';' | '\t' {
  const counts = {
    ',': (headerLine.match(/,/g) ?? []).length,
    ';': (headerLine.match(/;/g) ?? []).length,
    '\t': (headerLine.match(/\t/g) ?? []).length,
  };
  if (counts[';'] > counts[','] && counts[';'] >= counts['\t']) return ';';
  if (counts['\t'] > counts[','] && counts['\t'] > counts[';']) return '\t';
  return ',';
}

/** Parses CSV, semicolon-separated, or TSV text into string rows 100% client-side. */
export function parseDelimitedTextToRows(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const firstNewline = cleaned.search(/\r?\n/);
  const firstLine = firstNewline >= 0 ? cleaned.slice(0, firstNewline) : cleaned;
  const delimiter = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length && rows.length < MAX_SCANNER_ROWS; i += 1) {
    const char = cleaned[i]!;
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentCell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && next === '\n') i += 1;
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += char;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0) && rows.length < MAX_SCANNER_ROWS) {
    rows.push(currentRow);
  }

  return rows;
}

export function detectSourceFormat(
  headers: string[],
  kind: 'csv' | 'xlsx',
): ScannerSourceFormat {
  if (kind === 'xlsx') return 'generic_xlsx';
  const normalized = new Set(headers.map(normalizeHeader));
  const shopifyHits = SHOPIFY_SIGNATURE_HEADERS.filter((sig) => normalized.has(sig)).length;
  return shopifyHits >= 2 ? 'shopify_csv' : 'generic_csv';
}

function findColumnIndex(headers: string[], aliases: readonly string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const exact = normalized.indexOf(alias);
    if (exact >= 0) return exact;
  }
  return normalized.findIndex((h) => aliases.some((alias) => h.includes(alias)));
}

function parseNumericCell(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[$€£,\s]/g, '').trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function auditScannerRowFields(fields: {
  hsCode: string;
  originCode: string;
  unitValue: number | null;
  totalValue: number | null;
}): ScannerFindingCode[] {
  const findings: ScannerFindingCode[] = [];
  const trimmedHs = fields.hsCode.trim();

  if (!trimmedHs) {
    findings.push('MISSING_HS_CODE');
  } else {
    const hasInvalidChars = /[^0-9.\s-]/.test(trimmedHs);
    const digitsOnly = trimmedHs.replace(/\D/g, '');
    if (hasInvalidChars || digitsOnly.length < 6 || digitsOnly.length > 10) {
      findings.push('INVALID_HS_FORMAT');
    }
  }

  if (!fields.originCode.trim()) {
    findings.push('MISSING_ORIGIN');
  }

  const effectiveVal = fields.unitValue ?? fields.totalValue;
  if (effectiveVal === null || effectiveVal <= 0) {
    findings.push('MISSING_COST_OR_VALUE');
  }

  return findings;
}

/** Normalizes raw tabular rows (Shopify CSV or generic CSV/XLSX) and runs the 4 audit checks. */
export function normalizeScannerRows(rawRows: string[][]): ScannerRow[] {
  if (rawRows.length < 2) return [];
  const headers = rawRows[0] ?? [];

  const skuIdx = findColumnIndex(headers, ['variant sku', 'sku', 'part number', 'codigo', 'ref']);
  const descIdx = findColumnIndex(headers, ['title', 'descripcion', 'description', 'producto', 'mercancia', 'name', 'handle']);
  const hsIdx = findColumnIndex(headers, ['hs code', 'hs (harmonized system) code', 'hs_code', 'codigo arancelario', 'partida', 'ncm', 'arancel', 'hs']);
  const originIdx = findColumnIndex(headers, ['country/region of origin', 'origin', 'country of origin', 'pais origen', 'origen', 'country']);
  const qtyIdx = findColumnIndex(headers, ['variant inventory qty', 'quantity', 'qty', 'cantidad', 'unidades']);
  const costIdx = findColumnIndex(headers, ['cost per item', 'unit value', 'unit_value', 'valor unitario', 'costo', 'cost', 'variant price', 'price', 'precio', 'cif', 'fob', 'valor', 'value']);
  const totalIdx = findColumnIndex(headers, ['total value', 'total_value', 'valor total', 'total']);

  const normalized: ScannerRow[] = [];
  for (let i = 1; i < rawRows.length; i += 1) {
    const row = rawRows[i] ?? [];
    if (row.every((cell) => !cell.trim())) continue;

    const sku = (skuIdx >= 0 ? row[skuIdx] : '')?.trim() || `ROW-${i}`;
    const description = (descIdx >= 0 ? row[descIdx] : '')?.trim() || sku;
    const hsCode = (hsIdx >= 0 ? row[hsIdx] : '')?.trim() || '';
    const originCode = (originIdx >= 0 ? row[originIdx] : '')?.trim().toUpperCase() || '';
    const parsedQty = qtyIdx >= 0 ? parseNumericCell(row[qtyIdx]) : null;
    const quantity = parsedQty !== null && parsedQty > 0 ? parsedQty : 1;
    const unitValue = costIdx >= 0 ? parseNumericCell(row[costIdx]) : null;
    const totalValue = totalIdx >= 0 ? parseNumericCell(row[totalIdx]) : null;

    normalized.push({
      lineNumber: i,
      sku,
      description,
      hsCode,
      originCode,
      quantity,
      unitValue,
      totalValue,
      findings: auditScannerRowFields({ hsCode, originCode, unitValue, totalValue }),
    });
  }

  return normalized;
}
