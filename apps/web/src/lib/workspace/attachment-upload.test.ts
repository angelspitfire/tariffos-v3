// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractWorkspaceAttachments } from './attachment-upload';

describe('extractWorkspaceAttachments', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('aborts hung extraction requests at timeoutMs and falls back cleanly without blocking UI', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'factura-pesada.pdf', {
      type: 'application/pdf',
    });

    const promise = extractWorkspaceAttachments([file], { timeoutMs: 250 });
    await vi.advanceTimersByTimeAsync(260);
    const result = await promise;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(1);
    expect(result[0]?.name).toBe('factura-pesada.pdf');
    expect(result[0]?.extractedText).toBeUndefined();
  });

  it('routes CSV files with more than 25 data rows to signed Storage upload with storageKey and preview', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/batch/upload-url') {
        return new Response(
          JSON.stringify({ mode: 'cloud', storageKey: 'tenant-ve/1-grande.csv', signedUrl: 'https://storage.test/put' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const rows = ['SKU,Descripcion,Origen,CIF'];
    for (let i = 1; i <= 30; i += 1) rows.push(`SKU-${i},Producto industrial ${i},CN,${100 + i}`);
    const file = new File([rows.join('\n')], 'grande.csv', { type: 'text/csv' });

    const [att] = await extractWorkspaceAttachments([file]);
    expect(att?.storageKey).toBe('tenant-ve/1-grande.csv');
    expect(att?.estimatedRows).toBe(30);
    expect(att?.extractedText).toContain('SKU-1');
    expect(fetchMock).toHaveBeenCalledWith('/api/batch/upload-url', expect.objectContaining({ method: 'POST' }));
    expect(fetchMock).toHaveBeenCalledWith('https://storage.test/put', expect.objectContaining({ method: 'PUT' }));
  });

  it('routes scanned PDFs (< 40 chars text layer) to signed Storage upload with scannedPdf flag', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/attachments/extract') {
        return new Response(
          JSON.stringify({ kind: 'pdf', text: '   ', pagesExtracted: 0 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === '/api/batch/upload-url') {
        return new Response(
          JSON.stringify({ mode: 'cloud', storageKey: 'tenant-ve/2-scan.pdf', signedUrl: 'https://storage.test/put-pdf' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'scan.pdf', { type: 'application/pdf' });
    const [att] = await extractWorkspaceAttachments([file]);

    expect(att?.storageKey).toBe('tenant-ve/2-scan.pdf');
    expect(att?.scannedPdf).toBe(true);
  });

  it('routes XLSX with rowCount > 26 to signed Storage upload while keeping compact header preview', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/attachments/extract') {
        return new Response(
          JSON.stringify({ kind: 'xlsx', text: 'SKU | Descripcion\nP-1 | Bomba centrífuga', rowCount: 85 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === '/api/batch/upload-url') {
        return new Response(
          JSON.stringify({ mode: 'cloud', storageKey: 'tenant-ve/3-manifest.xlsx', signedUrl: 'https://storage.test/put-xlsx' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const file = new File([new Uint8Array([0x50, 0x4b])], 'manifest.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const [att] = await extractWorkspaceAttachments([file]);

    expect(att?.storageKey).toBe('tenant-ve/3-manifest.xlsx');
    expect(att?.estimatedRows).toBe(84);
  });

  it('does not route pretty-printed JSON files to batch storage upload', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const prettyJson = JSON.stringify({ items: Array.from({ length: 40 }, (_, i) => ({ id: i })) }, null, 2);
    const file = new File([prettyJson], 'specs.json', { type: 'application/json' });
    const [att] = await extractWorkspaceAttachments([file]);

    expect(att?.storageKey).toBeUndefined();
    expect(att?.extractedText).toContain('"items"');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('routes multi-page digital PDFs (> 5 pages) to storageKey with compact preview', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/attachments/extract') {
        return new Response(
          JSON.stringify({ kind: 'pdf', text: 'Linea 1\nLinea 2\n' + 'Producto '.repeat(20), pagesExtracted: 6 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === '/api/batch/upload-url') {
        return new Response(
          JSON.stringify({ mode: 'cloud', storageKey: 'tenant-ve/4-multi.pdf', signedUrl: 'https://storage.test/put-multi' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(null, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'multi.pdf', { type: 'application/pdf' });
    const [att] = await extractWorkspaceAttachments([file]);

    expect(att?.storageKey).toBe('tenant-ve/4-multi.pdf');
    expect(att?.scannedPdf).toBeUndefined();
  });

  it('populates warningMessage on legacy .xls files and timed-out binary extractions', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const xlsFile = new File([new Uint8Array([0xd0, 0xcf])], 'precios.xls', {
      type: 'application/vnd.ms-excel',
    });
    const [xlsAtt] = await extractWorkspaceAttachments([xlsFile]);
    expect((xlsAtt as { warningMessage?: string })?.warningMessage).toMatch(/\.xls.*\.xlsx/i);

    const pdfFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'timeout.pdf', {
      type: 'application/pdf',
    });
    const promise = extractWorkspaceAttachments([pdfFile], { timeoutMs: 250 });
    await vi.advanceTimersByTimeAsync(260);
    const [pdfAtt] = await promise;
    expect((pdfAtt as { warningMessage?: string })?.warningMessage).toMatch(/Sin texto extraído/i);
  });
});
