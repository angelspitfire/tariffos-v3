import { describe, expect, it } from 'vitest';
import {
  buildAutoclassifyPrompt,
  parseBrowserXlsxBuffer,
  parseDelimitedTextToRows,
  scanRawRows,
} from './index';

function buildMinimalXlsx(sheetXml: string, sharedStringsXml?: string): Uint8Array {
  const enc = new TextEncoder();
  const entries: Array<{ name: string; data: Uint8Array }> = [
    { name: 'xl/worksheets/sheet1.xml', data: enc.encode(sheetXml) },
  ];
  if (sharedStringsXml) {
    entries.push({ name: 'xl/sharedStrings.xml', data: enc.encode(sharedStringsXml) });
  }

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // stored (method 0)
    lv.setUint32(18, entry.data.length, true);
    lv.setUint32(22, entry.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    localParts.push(local, entry.data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, entry.data.length, true);
    cv.setUint32(24, entry.data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length + entry.data.length;
  }

  const centralSize = centralParts.reduce((acc, c) => acc + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

describe('client-side scanner', () => {
  it('parses standard Shopify product export CSV and flags all 4 audit findings', async () => {
    const shopifyCsv = [
      'Handle,Title,Variant SKU,Variant Inventory Qty,Variant Price,Cost per item,HS Code,Country/Region of origin',
      'bomba-centrifuga,Bomba centrífuga industrial,PUMP-01,2,750.00,500.00,8413.70.10.00,US',
      'valvula-acero,Válvula de acero inoxidable,VALVE-02,1,200.00,120.00,,CO',
      'sensor-presion,Sensor de presión digital,SENS-03,3,95.00,45.00,ABC-12,DE',
      'filtro-aceite,Filtro de aceite hidráulico,FILT-04,5,30.00,,8421.23.00.00,',
    ].join('\n');

    const rawRows = parseDelimitedTextToRows(shopifyCsv);
    const result = await scanRawRows(rawRows, {
      fileName: 'shopify-products.csv',
      kind: 'csv',
      jurisdictionId: 'VE',
      incoterm: 'CIF',
    });

    expect(result.summary.sourceFormat).toBe('shopify_csv');
    expect(result.summary.totalRows).toBe(4);
    expect(result.summary.validRows).toBe(1);
    expect(result.summary.rowsWithFindings).toBe(3);
    expect(result.summary.missingHsCount).toBe(1);
    expect(result.summary.invalidHsCount).toBe(1);
    expect(result.summary.missingOriginCount).toBe(1);
    expect(result.summary.missingCostCount).toBe(1);

    expect(result.rows[0]?.findings).toEqual([]);
    expect(result.rows[1]?.findings).toEqual(['MISSING_HS_CODE']);
    expect(result.rows[2]?.findings).toEqual(['INVALID_HS_FORMAT']);
    expect(result.rows[3]?.findings).toEqual(['MISSING_ORIGIN', 'MISSING_COST_OR_VALUE']);

    expect(result.deterministicBatch).not.toBeNull();
    expect(result.deterministicBatch?.inputHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.deterministicBatch?.totals.customsValue).toBeGreaterThan(0);
  });

  it('parses generic semicolon-delimited CSV and builds autoclassify prompt for missing/invalid HS rows', async () => {
    const genericCsv = [
      'SKU;Descripcion;Partida;Origen;Cantidad;Valor Unitario',
      'SKU-10;Motor eléctrico trifásico 5HP;;CN;2;320.50',
      'SKU-11;Cable de cobre aislado;8544.49.10.00;BR;10;15.00',
    ].join('\n');

    const rawRows = parseDelimitedTextToRows(genericCsv);
    const result = await scanRawRows(rawRows, {
      fileName: 'manifiesto.csv',
      kind: 'csv',
    });

    expect(result.summary.sourceFormat).toBe('generic_csv');
    expect(result.summary.missingHsCount).toBe(1);

    const prompt = buildAutoclassifyPrompt(result.rows);
    expect(prompt).toContain('SKU-10');
    expect(prompt).toContain('Motor eléctrico trifásico 5HP');
    expect(prompt).not.toContain('SKU-11');
  });

  it('parses .xlsx buffer 100% client-side without node:zlib', async () => {
    const sharedStrings =
      '<sst><si><t>SKU</t></si><si><t>Producto</t></si><si><t>HS Code</t></si><si><t>Origen</t></si><si><t>Valor</t></si><si><t>Compresor rotativo</t></si></sst>';
    const sheetXml =
      '<worksheet><sheetData>' +
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c></row>' +
      '<row r="2"><c r="A2" t="inlineStr"><is><t>COMP-1</t></is></c><c r="B2" t="s"><v>5</v></c><c r="C2" t="inlineStr"><is><t>8414.30.99.00</t></is></c><c r="D2" t="inlineStr"><is><t>US</t></is></c><c r="E2"><v>450</v></c></row>' +
      '</sheetData></worksheet>';

    const xlsxBytes = buildMinimalXlsx(sheetXml, sharedStrings);
    const rows = await parseBrowserXlsxBuffer(xlsxBytes);

    expect(rows).toEqual([
      ['SKU', 'Producto', 'HS Code', 'Origen', 'Valor'],
      ['COMP-1', 'Compresor rotativo', '8414.30.99.00', 'US', '450'],
    ]);
  });
});
