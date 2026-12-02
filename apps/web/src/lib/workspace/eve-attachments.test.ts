import { describe, expect, it } from 'vitest';
import { buildEvePayloadWithAttachments, parseEveUserDisplay } from './eve-attachments';
import type { WorkspaceAttachment } from './types';

describe('buildEvePayloadWithAttachments', () => {
  it('returns plain trimmed string when there are no attachments', () => {
    expect(buildEvePayloadWithAttachments('  Clasificar laptop  ', [])).toBe('Clasificar laptop');
  });

  it('combines extracted document text and base64 image files into EveMessageContent parts', () => {
    const attachments: WorkspaceAttachment[] = [
      {
        id: 'att-1',
        name: 'factura.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1200,
        extractedText: '20 cajas de tornillos M8 acero inoxidable',
      },
      {
        id: 'att-2',
        name: 'etiqueta.png',
        mimeType: 'image/png',
        sizeBytes: 512,
        imageDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
      },
    ];

    const payload = buildEvePayloadWithAttachments('Clasifica esta mercancía', attachments);
    expect(Array.isArray(payload)).toBe(true);
    expect(payload).toEqual([
      {
        type: 'text',
        text: 'Clasifica esta mercancía\n\n[Adjunto: factura.pdf]\n20 cajas de tornillos M8 acero inoxidable',
      },
      {
        type: 'file',
        data: 'iVBORw0KGgoAAAANSUhEUg==',
        mediaType: 'image/png',
        filename: 'etiqueta.png',
      },
    ]);
  });

  it('parseEveUserDisplay strips extracted [Adjunto: ...] text blocks and returns clean prompt + filenames', () => {
    const raw =
      'DAME LAS CARACTERISTICAS DE ESE COMPRESOR\n\n[Adjunto: PI_RTF100.pdf]\nProforma Invoice 123\nMotor 75kW BAOSI\n\n[Adjunto: ficha.txt]\n8 bar 12.6 m3/min';

    expect(parseEveUserDisplay(raw)).toEqual({
      displayText: 'DAME LAS CARACTERISTICAS DE ESE COMPRESOR',
      attachmentNames: ['PI_RTF100.pdf', 'ficha.txt'],
    });

    expect(parseEveUserDisplay('[Adjunto: solo.pdf]\nContenido largo del PDF')).toEqual({
      displayText: '',
      attachmentNames: ['solo.pdf'],
    });
  });

  it('serializes storageKey metadata for heavy/scanned attachments and keeps display chips clean', () => {
    const attachments: WorkspaceAttachment[] = [
      {
        id: 'att-heavy',
        name: 'factura-184.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        sizeBytes: 240_000,
        storageKey: 'tenant-ve/123-factura-184.xlsx',
        estimatedRows: 184,
        extractedText: 'SKU | Descripcion\nT-1 | Transformador 25kVA',
      },
      {
        id: 'att-scan',
        name: 'bl-escaneado.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1_900_000,
        storageKey: 'tenant-ve/124-bl-escaneado.pdf',
        scannedPdf: true,
      },
    ];

    const payload = buildEvePayloadWithAttachments('Clasifica el manifiesto', attachments);
    expect(Array.isArray(payload)).toBe(true);
    const textPart = Array.isArray(payload) ? payload[0] : null;
    expect(textPart && 'text' in textPart ? textPart.text : '').toContain(
      '[Adjunto: factura-184.xlsx | storageKey=tenant-ve/123-factura-184.xlsx | mimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet | estimatedRows=184]',
    );
    expect(textPart && 'text' in textPart ? textPart.text : '').toContain(
      '[Adjunto: bl-escaneado.pdf | storageKey=tenant-ve/124-bl-escaneado.pdf | mimeType=application/pdf | scannedPdf=true]',
    );

    const parsed = parseEveUserDisplay(textPart && 'text' in textPart ? textPart.text : '');
    expect(parsed).toEqual({
      displayText: 'Clasifica el manifiesto',
      attachmentNames: ['factura-184.xlsx', 'bl-escaneado.pdf'],
    });
  });

  it('retains [Adjunto: ...] header when extraction/storage fails and sanitizes brackets/pipes in filenames', () => {
    const attachments: WorkspaceAttachment[] = [
      {
        id: 'att-fallback',
        name: 'factura [v2] | copia.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 500_000,
      },
    ];
    const payload = buildEvePayloadWithAttachments('Clasifica esto', attachments);
    const textPart = Array.isArray(payload) ? payload[0] : null;
    const raw = textPart && 'text' in textPart ? textPart.text : '';
    expect(raw).toContain('[Adjunto: factura (v2) - copia.pdf]');
    expect(parseEveUserDisplay(raw)).toEqual({
      displayText: 'Clasifica esto',
      attachmentNames: ['factura (v2) - copia.pdf'],
    });
  });
});
