const MAX_ROWS = 2_000;
const EOCD_SIGNATURE = 0x06054b50;
const CD_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number.parseInt(dec, 10)));
}

function columnLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function findEocdOffset(view: DataView, length: number): number {
  const minOffset = Math.max(0, length - 65_557);
  for (let i = length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) return i;
  }
  return -1;
}

async function inflateDeflateRaw(compressed: Uint8Array): Promise<string> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Tu navegador no soporta descompresión XLSX local (DecompressionStream). Exporta como CSV.');
  }
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  await writer.write(new Uint8Array(compressed));
  await writer.close();
  const decompressed = await new Response(stream.readable).arrayBuffer();
  return new TextDecoder('utf-8').decode(decompressed);
}

async function readZipEntries(bytes: Uint8Array): Promise<Map<string, string>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder('utf-8');
  const files = new Map<string, string>();
  const eocdOffset = findEocdOffset(view, bytes.byteLength);
  if (eocdOffset < 0) return files;

  const entryCount = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  for (let i = 0; i < entryCount && cdOffset + 46 <= eocdOffset; i += 1) {
    if (view.getUint32(cdOffset, true) !== CD_SIGNATURE) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localOffset = view.getUint32(cdOffset + 42, true);
    const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    const isRelevant =
      name === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/i.test(name);
    if (!isRelevant || localOffset + 30 > bytes.byteLength) continue;
    if (view.getUint32(localOffset, true) !== LOCAL_SIGNATURE) continue;

    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.byteLength) continue;

    const slice = bytes.subarray(dataStart, dataEnd);
    const content =
      method === 0
        ? decoder.decode(slice)
        : method === 8
          ? await inflateDeflateRaw(slice)
          : null;
    if (content !== null) files.set(name, content);
  }

  return files;
}

function parseSharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  const strings: string[] = [];
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/gi;
  const tRe = /<t\b[^>]*>([\s\S]*?)<\/t>/gi;

  for (const siMatch of xml.matchAll(siRe)) {
    const inner = siMatch[1] ?? '';
    const chunks: string[] = [];
    for (const tMatch of inner.matchAll(tRe)) {
      chunks.push(decodeXmlEntities(tMatch[1] ?? ''));
    }
    strings.push(chunks.join(''));
  }
  return strings;
}

function parseWorksheetRows(sheetXml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];
  const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/gi;
  const cellRe = /<c\b([^>]*)>([\s\S]*?)<\/c>/gi;

  for (const rowMatch of sheetXml.matchAll(rowRe)) {
    if (rows.length >= MAX_ROWS) break;
    const cells: string[] = [];
    for (const cellMatch of (rowMatch[1] ?? '').matchAll(cellRe)) {
      const attrs = cellMatch[1] ?? '';
      const body = cellMatch[2] ?? '';
      const refMatch = attrs.match(/\br="([A-Z]+)\d+"/i);
      const colIdx = refMatch ? columnLettersToIndex(refMatch[1]!.toUpperCase()) : cells.length;
      const typeMatch = attrs.match(/\bt="([^"]+)"/i);
      const cellType = typeMatch?.[1] ?? '';

      let value = '';
      if (cellType === 'inlineStr') {
        const tMatches = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gi)];
        value = tMatches.map((m) => decodeXmlEntities(m[1] ?? '')).join('');
      } else {
        const vMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/i);
        const raw = decodeXmlEntities(vMatch?.[1] ?? '');
        value = cellType === 's' ? (sharedStrings[Number.parseInt(raw, 10)] ?? '') : raw;
      }

      while (cells.length <= colIdx) cells.push('');
      cells[colIdx] = value.trim();
    }
    if (cells.some((c) => c.length > 0)) rows.push(cells);
  }
  return rows;
}

/** Parses `.xlsx` OOXML spreadsheets 100% in the browser (0 bytes uploaded). */
export async function parseBrowserXlsxBuffer(input: ArrayBuffer | Uint8Array): Promise<string[][]> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const files = await readZipEntries(bytes);
  const sharedStrings = parseSharedStrings(files.get('xl/sharedStrings.xml'));
  const sheetXml =
    files.get('xl/worksheets/sheet1.xml') ??
    [...files.entries()].find(([name]) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))?.[1];
  if (!sheetXml) return [];
  return parseWorksheetRows(sheetXml, sharedStrings);
}
