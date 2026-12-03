import { isCloudModeEnabled } from '@/lib/runtime-config';
import { createInMemoryBillingHandlers } from './in-memory/billing';
import { createInMemoryCatalogHandlers } from './in-memory/catalog';
import { createPrismaBillingHandlers } from './prisma/billing';
import { createPrismaCatalogHandlers } from './prisma/catalog';
import { createPrismaTelemetryHandlers } from './prisma/telemetry';
import type { AdminStore } from './types';

export function createInMemoryAdminStore(): AdminStore {
  return {
    mode: 'offline',
    ...createInMemoryCatalogHandlers(),
    ...createInMemoryBillingHandlers(),
  };
}

export function createPrismaAdminStore(): AdminStore {
  return {
    mode: 'cloud',
    ...createPrismaCatalogHandlers(),
    ...createPrismaTelemetryHandlers(),
    ...createPrismaBillingHandlers(),
  };
}

export function getAdminStore(): AdminStore {
  return isCloudModeEnabled() ? createPrismaAdminStore() : createInMemoryAdminStore();
}

export type {
  AdminAiQualityListResult,
  AdminAiQualityQuery,
  AdminAuditEventInput,
  AdminEmailProviderStatus,
  AdminOverviewData,
  AdminStore,
  AdminStoreMode,
  AdminStoreResult,
} from './types';
