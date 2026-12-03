import {
  computeOfflineDraftDiff,
  discardOfflineDraft,
  listOfflineCountriesSummary,
  listOfflineDocuments,
  publishOfflineDraft,
  stageOfflineDocument,
  toOfflineDraftSummary,
  upsertOfflineCountry,
} from '@/lib/admin/ingestion-offline-store';
import { appendOfflineAudit } from '@/lib/admin/offline-store';
import type { AdminStore } from '../types';

export function createInMemoryIngestionHandlers(): Pick<
  AdminStore,
  | 'listIngestionCountries'
  | 'upsertIngestionCountry'
  | 'listIngestionDocuments'
  | 'stageIngestionDocument'
  | 'getIngestionDraftDiff'
  | 'publishIngestionDraft'
  | 'discardIngestionDraft'
  | 'createIngestionUploadUrl'
> {
  return {
    async listIngestionCountries() {
      return listOfflineCountriesSummary();
    },

    async upsertIngestionCountry(input, actor) {
      const saved = upsertOfflineCountry(input);
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'ingestion.country_upserted', targetType: 'country', targetId: saved.code, tenantId: null,
        beforeState: null, afterState: saved,
        reason: `Configuración de país ${saved.code} (${saved.nomenclatureDigits} dígitos)`,
      });
      return saved;
    },

    async listIngestionDocuments(countryCode, status) {
      return listOfflineDocuments(countryCode, status);
    },

    async stageIngestionDocument(input, actor) {
      const { chunkLegalDocument } = await import('@tariffos/database');
      const textContent = input.content ?? '';
      const chunkFormat = input.sourceFormat === 'pdf' || input.sourceFormat === 'markdown' ? input.sourceFormat : 'txt';
      const chunks = input.legalType === 'TARIFF_SCHEDULE'
        ? []
        : chunkLegalDocument({ title: input.title, content: textContent, format: chunkFormat });
      const staged = stageOfflineDocument({
        countryCode: input.countryCode, legalType: input.legalType, hierarchyPath: input.hierarchyPath,
        title: input.title, content: textContent, sourceFile: input.sourceFile ?? null,
        officialDocumentNumber: input.officialDocumentNumber ?? null, decreeNumber: input.decreeNumber ?? null,
        validFromDate: input.validFromDate, chunks,
      });
      appendOfflineAudit({
        actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
        action: 'ingestion.draft_staged', targetType: 'legal_document', targetId: staged.id, tenantId: null,
        beforeState: null, afterState: { countryCode: staged.countryCode, hierarchyPath: staged.hierarchyPath, status: 'DRAFT' },
        reason: `Borrador cargado: ${staged.title}`,
      });
      return { ok: true, data: { queued: false, document: toOfflineDraftSummary(staged) } };
    },

    async getIngestionDraftDiff(id) {
      try {
        return { ok: true, data: computeOfflineDraftDiff(id) };
      } catch (err) {
        return { ok: false, status: 404, error: err instanceof Error ? err.message : 'Draft not found' };
      }
    },

    async publishIngestionDraft(id, actor) {
      try {
        const result = publishOfflineDraft(id);
        appendOfflineAudit({
          actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
          action: 'ingestion.draft_published', targetType: 'legal_document', targetId: result.publishedId,
          tenantId: null, beforeState: { status: 'DRAFT' }, afterState: result,
          reason: `Publicación de ${result.countryCode}/${result.hierarchyPath} (derogados: ${result.derogatedCount})`,
        });
        return { ok: true, data: result };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Publish failed';
        return { ok: false, status: msg.includes('DRAFT') ? 409 : 404, error: msg };
      }
    },

    async discardIngestionDraft(id, actor) {
      try {
        const deleted = discardOfflineDraft(id);
        appendOfflineAudit({
          actorUserId: actor.userId, actorEmail: actor.userEmail, actorRole: actor.role,
          action: 'ingestion.draft_discarded', targetType: 'legal_document', targetId: id, tenantId: null,
          beforeState: { id, status: 'DRAFT' }, afterState: null, reason: 'Descarte de borrador legal',
        });
        return { ok: true, data: deleted };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Not found';
        return { ok: false, status: msg.includes('DRAFT') ? 409 : 404, error: msg };
      }
    },

    async createIngestionUploadUrl() {
      return { ok: true, data: { mode: 'offline', directInline: true } };
    },
  };
}
