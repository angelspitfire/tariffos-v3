import type { LegalNoteRecord, SkuPrecedentRecord } from '../../lib/pipeline/types.js';

/**
 * Hexagonal port for legal notes (section/chapter/exemption notes)
 * and tenant-validated SKU precedents (`ProductMaster`).
 */
export interface LegalKnowledgePort {
  getLegalNotes(countryCode: string, hsPrefix: string): Promise<LegalNoteRecord[]>;
  findSkuPrecedent(tenantId: string, skuOrDescription: string): Promise<SkuPrecedentRecord | null>;
}
