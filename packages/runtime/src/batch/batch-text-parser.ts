import type { InvoiceItemInput } from '@tariffos/agent';

function splitDelimitedRow(line: string, delimiter: string): string[] {
  if (delimiter !== ',') {
    return line.split(delimiter).map((cell) => cell.trim());
  }
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(sample: string): string | null {
  if (sample.includes('|')) return '|';
  if (sample.includes('\t')) return '\t';
  if (sample.includes(',')) return ',';
  return null;
}

function isHeaderRow(cells: string[]): boolean {
  const joined = cells.map((c) => c.toLowerCase()).join(' ');
  return (
    joined.includes('description') ||
    joined.includes('descripcion') ||
    joined.includes('descripción') ||
    (joined.includes('sku') && (joined.includes('cif') || joined.includes('origin')))
  );
}

function parseNumberSafe(value: string | undefined, fallback = 0): number {
  if (!value) return fallback;
  const cleaned = value.replace(/[$,\s]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function detectColumnMap(headers: readonly string[]): {
  sku?: number;
  description?: number;
  origin?: number;
  cif?: number;
  quantity?: number;
} | null {
  const norm = headers.map((h) =>
    h
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim(),
  );
  const findCol = (keywords: readonly string[]) => {
    const idx = norm.findIndex((h) => keywords.some((kw) => h.includes(kw)));
    return idx >= 0 ? idx : undefined;
  };
  const description = findCol(['description', 'descripcion', 'mercancia', 'producto', 'detalle', 'item']);
  if (description === undefined) return null;
  return {
    description,
    sku: findCol(['sku', 'codigo', 'code', 'ref', 'part']),
    origin: findCol(['origin', 'origen', 'pais', 'country']),
    cif: findCol(['cif', 'fob', 'valor', 'value', 'precio', 'monto', 'amount']),
    quantity: findCol(['qty', 'cantidad', 'quantity', 'unidades', 'units']),
  };
}

/**
 * Parse CSV, pipe-delimited, tab-delimited, or plain newline text into InvoiceItemInput rows.
 */
export function parseBatchTextToItems(text: string, defaultOrigin = 'CN'): InvoiceItemInput[] {
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length === 0) return [];

  const delimiter = detectDelimiter(rawLines[0]);
  if (!delimiter) {
    return rawLines.map((description, idx) => ({
      lineId: `line-${idx + 1}`,
      description,
      originCountry: defaultOrigin,
      cifValue: 0,
    }));
  }

  const firstCells = splitDelimitedRow(rawLines[0], delimiter);
  const hasHeader = isHeaderRow(firstCells);
  const colMap = hasHeader ? detectColumnMap(firstCells) : null;
  const startIndex = hasHeader ? 1 : 0;
  const items: InvoiceItemInput[] = [];

  for (let i = startIndex; i < rawLines.length; i += 1) {
    const cells = splitDelimitedRow(rawLines[i], delimiter);
    if (cells.length === 0 || cells.every((c) => c.length === 0)) continue;

    if (cells.length === 1) {
      items.push({
        lineId: `line-${items.length + 1}`,
        description: cells[0],
        originCountry: defaultOrigin,
        cifValue: 0,
      });
      continue;
    }

    const sku = colMap ? (colMap.sku !== undefined ? cells[colMap.sku] : undefined) : cells[0];
    const description = colMap ? cells[colMap.description!] : cells[1];
    const origin = colMap ? (colMap.origin !== undefined ? cells[colMap.origin] : undefined) : cells[2];
    const cifRaw = colMap ? (colMap.cif !== undefined ? cells[colMap.cif] : undefined) : cells[3];
    const qtyRaw = colMap ? (colMap.quantity !== undefined ? cells[colMap.quantity] : undefined) : cells[4];
    if (!description) continue;

    items.push({
      lineId: `line-${items.length + 1}`,
      sku: sku || undefined,
      description,
      originCountry: origin && origin.length >= 2 ? origin.toUpperCase() : defaultOrigin,
      cifValue: parseNumberSafe(cifRaw, 0),
      quantity: qtyRaw ? parseNumberSafe(qtyRaw, 1) : undefined,
    });
  }

  return items;
}
