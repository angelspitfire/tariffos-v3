import { prisma } from '@tariffos/database';
import type { CountryConfigInput, CountryIngestionSummary } from '@tariffos/shared-types';
import { inngest } from '@/lib/inngest/client';
import { LEGAL_DOCUMENTS_BUCKET, resolveIndexingKind } from '@/lib/inngest/legal-ingestion-helpers';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { AdminStore } from '../types';
import { writeCloudAdminAudit } from './audit-writer';

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140) || 'document.bin';
}

export function createPrismaIngestionHandlers(): Pick<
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
      const [countries, docGroups, tariffGroups, embeddingGroups] = await Promise.all([
        prisma.country.findMany({ orderBy: { code: 'asc' } }),
        prisma.legalKnowledgeParent.groupBy({ by: ['countryCode', 'status'], _count: { _all: true } }),
        prisma.nationalTariff.groupBy({ by: ['countryCode'], where: { isActive: true, isDerogated: false }, _count: { _all: true } }),
        prisma.tariffNodeEmbedding.groupBy({ by: ['countryCode'], _count: { _all: true } }),
      ]);
      const tariffMap = new Map(tariffGroups.map((g) => [g.countryCode, g._count._all]));
      const embedMap = new Map(embeddingGroups.map((g) => [g.countryCode, g._count._all]));

      return [...countries]
        .sort((a, b) => (a.code === 'VE' ? -1 : b.code === 'VE' ? 1 : a.code.localeCompare(b.code)))
        .map((c): CountryIngestionSummary => {
          const docs = docGroups.filter((d) => d.countryCode === c.code);
          const count = (status: string) => docs.find((d) => d.status === status)?._count._all ?? 0;
          return {
            code: c.code, name: c.name, legislation: c.legislation, nomenclatureDigits: c.nomenclatureDigits,
            codeGrouping: c.codeGrouping, datasetVersion: c.datasetVersion, isActive: c.isActive,
            publishedDocuments: count('PUBLISHED'), draftDocuments: count('DRAFT'), derogatedDocuments: count('DEROGATED'),
            activeTariffs: tariffMap.get(c.code) ?? 0, embeddedTariffs: embedMap.get(c.code) ?? 0,
          };
        });
    },

    async upsertIngestionCountry(input, actor) {
      const { primeCountry } = await import('@tariffos/database');
      const saved = await prisma.$transaction(async (tx) => {
        const row = await tx.country.upsert({
          where: { code: input.code },
          create: {
            code: input.code, name: input.name, legislation: input.legislation,
            nomenclatureDigits: input.nomenclatureDigits, codeGrouping: input.codeGrouping,
            datasetVersion: input.datasetVersion ?? null, isActive: input.isActive,
          },
          update: {
            name: input.name, legislation: input.legislation,
            nomenclatureDigits: input.nomenclatureDigits, codeGrouping: input.codeGrouping,
            datasetVersion: input.datasetVersion ?? null, isActive: input.isActive,
          },
        });
        await writeCloudAdminAudit(tx, {
          actor, action: 'ingestion.country_upserted', targetType: 'country', targetId: row.code,
          afterState: { code: row.code, name: row.name, nomenclatureDigits: row.nomenclatureDigits, codeGrouping: row.codeGrouping },
          reason: `Configuración de país ${row.code}`,
        });
        return row;
      });
      primeCountry(saved);
      return saved as unknown as CountryConfigInput;
    },

    async listIngestionDocuments(countryCode, status) {
      const { listCloudDocumentsWithEmbeddingCounts } = await import('@/lib/admin/ingestion-cloud-stage');
      return listCloudDocumentsWithEmbeddingCounts(countryCode, status);
    },

    async stageIngestionDocument(input, actor) {
      const textContent = input.content ?? '';
      if (Boolean(input.storageKey) || (input.sourceFormat === 'pdf' && !textContent.trim())) {
        await inngest.send({ name: 'legal/document.uploaded', data: input });
        await writeCloudAdminAudit(prisma, {
          actor, action: 'ingestion.upload_queued', targetType: 'legal_document',
          targetId: input.storageKey ?? `${input.countryCode}/${input.hierarchyPath}`,
          afterState: { countryCode: input.countryCode, hierarchyPath: input.hierarchyPath, storageKey: input.storageKey ?? null },
          reason: `Encolado en Inngest: ${input.title}`,
        });
        return { ok: true, data: { queued: true } };
      }
      const [{ DraftDateCollisionError }, { stageCloudInlineDocument }] = await Promise.all([
        import('@tariffos/database'),
        import('@/lib/admin/ingestion-cloud-stage'),
      ]);
      try {
        const res = await stageCloudInlineDocument(input, actor);
        return { ok: true, data: { queued: false, ...res } };
      } catch (err) {
        if (err instanceof DraftDateCollisionError) {
          return { ok: false, status: 409, error: err.message, code: 'DATE_COLLISION' };
        }
        return { ok: false, status: 400, error: err instanceof Error ? err.message : 'Failed to stage document' };
      }
    },

    async getIngestionDraftDiff(id) {
      const { computeDraftDiff } = await import('@tariffos/database');
      try {
        return { ok: true, data: await computeDraftDiff(prisma, id) };
      } catch (err) {
        return { ok: false, status: 404, error: err instanceof Error ? err.message : 'Draft not found' };
      }
    },

    async publishIngestionDraft(id, actor) {
      const { publishLegalDraft } = await import('@tariffos/database');
      let published: Awaited<ReturnType<typeof publishLegalDraft>>;
      try {
        published = await publishLegalDraft(prisma, id);
        await writeCloudAdminAudit(prisma, {
          actor, action: 'ingestion.draft_published', targetType: 'legal_document', targetId: published.publishedId,
          afterState: published,
          reason: `Publicación de ${published.countryCode}/${published.hierarchyPath} (derogados: ${published.derogatedCount})`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Publish failed';
        const status = msg.includes('DRAFT') ? 409 : /not found|no encontrado/i.test(msg) ? 404 : 500;
        return { ok: false, status, error: msg };
      }
      let indexingEnqueued = true;
      let warning: string | undefined;
      try {
        await inngest.send({
          name: 'legal/draft.published',
          data: { parentId: published.publishedId, countryCode: published.countryCode, legalType: published.legalType, kind: resolveIndexingKind(published.legalType) },
        });
      } catch (err) {
        indexingEnqueued = false;
        warning = err instanceof Error ? `Publicado en BD, pero falló el encolado de indexación: ${err.message}` : 'Publicado en BD, pero falló el encolado de indexación.';
      }
      return { ok: true, data: { ...published, indexingEnqueued, ...(warning ? { warning } : {}) } };
    },

    async discardIngestionDraft(id, actor) {
      const { discardLegalDraft } = await import('@tariffos/database');
      try {
        const deleted = await discardLegalDraft(prisma, id);
        await writeCloudAdminAudit(prisma, {
          actor, action: 'ingestion.draft_discarded', targetType: 'legal_document', targetId: id, reason: 'Descarte de borrador legal',
        });
        return { ok: true, data: deleted };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Not found';
        return { ok: false, status: msg.includes('DRAFT') ? 409 : 404, error: msg };
      }
    },

    async createIngestionUploadUrl(input) {
      const storageKey = `${input.countryCode}/${Date.now()}-${sanitizeFileName(input.fileName)}`;
      const supabase = createSupabaseAdminClient();
      const { data, error } = await supabase.storage.from(LEGAL_DOCUMENTS_BUCKET).createSignedUploadUrl(storageKey);
      if (error || !data?.signedUrl) {
        return { ok: false, status: 500, error: error?.message ?? 'No se pudo generar URL de subida firmada' };
      }
      return { ok: true, data: { mode: 'cloud', directInline: false, storageKey, signedUrl: data.signedUrl } };
    },
  };
}
