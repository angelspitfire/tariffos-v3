import { escapePdfLiteral, type PdfDocumentBuilder } from './pdf-writer';

export interface PdfSealStampInput {
  hsCode: string;
  date: string;
  approvedBy?: string;
  brokerLicense?: string;
  jurisdiction: string;
}

const SEAL_RGB = '0.114 0.306 0.847';

/**
 * Draws a clean single-border brand-blue certification block into a PDF dossier.
 */
export function drawSealStamp(doc: PdfDocumentBuilder, input: PdfSealStampInput): void {
  const meta = [
    input.date,
    input.approvedBy?.trim(),
    input.brokerLicense?.trim() ? `Lic. ${input.brokerLicense.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' - ');

  doc.drawBlock(70, (x, top) => [
    `q ${SEAL_RGB} RG 1 w ${x} ${top - 62} 250 58 re S Q`,
    `BT /F2 10 Tf 0.059 0.090 0.165 rg ${x + 12} ${top - 22} Td (${escapePdfLiteral(`Sellado - ${input.jurisdiction}`)}) Tj ET`,
    `BT /F3 11 Tf ${SEAL_RGB} rg ${x + 12} ${top - 37} Td (${escapePdfLiteral(input.hsCode)}) Tj ET`,
    `BT /F1 8.5 Tf 0.35 0.40 0.48 rg ${x + 12} ${top - 51} Td (${escapePdfLiteral(meta)}) Tj ET`,
  ]);
}
