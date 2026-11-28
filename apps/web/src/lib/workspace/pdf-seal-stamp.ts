import { escapePdfLiteral, type PdfDocumentBuilder } from './pdf-writer';

export interface PdfSealStampInput {
  hsCode: string;
  date: string;
  approvedBy?: string;
  brokerLicense?: string;
  jurisdiction: string;
}

const SEAL_RGB = '0.357 0.247 0.659';

/**
 * Draws the official TariffOS double-bordered violet rubber stamp block into a PDF dossier.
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
    `q ${SEAL_RGB} RG 1.6 w ${x} ${top - 62} 250 58 re S 0.6 w ${x + 3} ${top - 59} 244 52 re S Q`,
    `BT /F2 10 Tf ${SEAL_RGB} rg ${x + 12} ${top - 22} Td (${escapePdfLiteral(`SELLADO - ${input.jurisdiction}`)}) Tj ET`,
    `BT /F3 11 Tf ${SEAL_RGB} rg ${x + 12} ${top - 37} Td (${escapePdfLiteral(input.hsCode)}) Tj ET`,
    `BT /F1 8.5 Tf ${SEAL_RGB} rg ${x + 12} ${top - 51} Td (${escapePdfLiteral(meta)}) Tj ET`,
  ]);
}
