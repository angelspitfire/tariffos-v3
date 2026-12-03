import { AUTO_APPROVE_CONFIDENCE_THRESHOLD } from '@tariffos/agent';
import { billingService, db, type Prisma } from '@tariffos/database';
import type { ClassificationLinePayload } from '@tariffos/shared-types';

const BULK_LINE_CHUNK_SIZE = 100;
const BATCH_PERSIST_TIMEOUT_MS = 15_000;

/** Maps a classification line outcome into DB FilingLine status. */
export function mapLineStatus(line: ClassificationLinePayload): 'AUTO' | 'CONFIRM' | 'BLOCKED' | 'NEEDS_INFO' {
  if (line.tierUsed === 'pending_merceology') {
    return 'NEEDS_INFO';
  }
  if (line.tierUsed === 'pre_gate_blocked' || line.flags.some((f) => f.type === 'blocking')) {
    return 'BLOCKED';
  }
  return line.confidencePct >= AUTO_APPROVE_CONFIDENCE_THRESHOLD && line.verifiedAgainstDb
    ? 'AUTO'
    : 'CONFIRM';
}

function toFilingLineCreateInput(
  filingId: string,
  tenantId: string,
  line: ClassificationLinePayload,
  lineNumber: number,
): Prisma.FilingLineCreateManyInput {
  return {
    tenantId,
    filingId,
    lineNumber,
    description: line.product,
    hsCode: line.hsCode,
    confidence: line.confidencePct / 100,
    status: mapLineStatus(line),
    cifValue: line.duties.cif,
    taxBreakdown: line.duties as unknown as Prisma.InputJsonValue,
    rgiSteps: line.rgiSteps as unknown as Prisma.InputJsonValue,
    candidates: line.alternatives as unknown as Prisma.InputJsonValue,
    rawResult: line as unknown as Prisma.InputJsonValue,
  };
}

/**
 * Replaces classified batch lines in bulk inside a single `$tenantTransaction` (`timeout: 15_000`),
 * records tenant usage inside the same transaction context, and marks the parent `Filing` completed.
 */
export async function persistFilingLinesAndUsage(params: {
  filingId: string;
  tenantId: string;
  lines: readonly ClassificationLinePayload[];
}): Promise<{ persisted: number }> {
  const { filingId, tenantId, lines } = params;
  if (!process.env.DATABASE_URL) return { persisted: 0 };

  const tenantDb = db.forTenant(tenantId);
  await tenantDb.$tenantTransaction(
    async (tx) => {
      if (lines.length > 0) {
        await tx.filingLine.deleteMany({ where: { filingId, tenantId } });
        const rows = lines.map((line, idx) => toFilingLineCreateInput(filingId, tenantId, line, idx + 1));
        for (let offset = 0; offset < rows.length; offset += BULK_LINE_CHUNK_SIZE) {
          await tx.filingLine.createMany({
            data: rows.slice(offset, offset + BULK_LINE_CHUNK_SIZE),
          });
        }

        const totalInput = lines.reduce((sum, line) => sum + (line.tokenUsage?.inputTokens ?? 0), 0);
        const totalOutput = lines.reduce((sum, line) => sum + (line.tokenUsage?.outputTokens ?? 0), 0);
        if (typeof billingService.recordUsageDelta === 'function') {
          await billingService.recordUsageDelta(tenantId, {
            count: lines.length,
            inputTokens: totalInput,
            outputTokens: totalOutput,
          });
        } else {
          await billingService.incrementUsage(tenantId, 'classification', lines.length);
          if (
            (totalInput > 0 || totalOutput > 0) &&
            typeof billingService.incrementTokenUsage === 'function'
          ) {
            await billingService.incrementTokenUsage(tenantId, totalInput, totalOutput);
          }
        }
      }

      await tx.filing.updateMany({
        where: { id: filingId, tenantId },
        data: { status: 'Completed' },
      });
    },
    { timeout: BATCH_PERSIST_TIMEOUT_MS },
  );

  return { persisted: lines.length };
}
