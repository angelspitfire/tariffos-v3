import { isCloudModeEnabled } from '@/lib/runtime-config';
import { createInMemoryBillingHandlers } from './in-memory/billing';
import { createInMemoryCatalogHandlers } from './in-memory/catalog';
import { createInMemoryIngestionHandlers } from './in-memory/ingestion';
import { createInMemoryTenantHandlers } from './in-memory/tenants';
import { createPrismaBillingHandlers } from './prisma/billing';
import { createPrismaCatalogHandlers } from './prisma/catalog';
import { createPrismaIngestionHandlers } from './prisma/ingestion';
import { createPrismaTelemetryHandlers } from './prisma/telemetry';
import { createPrismaTenantLifecycleHandlers } from './prisma/tenants-lifecycle';
import { createPrismaTenantQueryHandlers } from './prisma/tenants-queries';
import type { AdminStore } from './types';

export function createInMemoryAdminStore(): AdminStore {
  return {
    mode: 'offline',
    ...createInMemoryCatalogHandlers(),
    ...createInMemoryBillingHandlers(),
    ...createInMemoryTenantHandlers(),
    ...createInMemoryIngestionHandlers(),
  };
}

export function createPrismaAdminStore(): AdminStore {
  return {
    mode: 'cloud',
    ...createPrismaCatalogHandlers(),
    ...createPrismaTelemetryHandlers(),
    ...createPrismaBillingHandlers(),
    ...createPrismaTenantQueryHandlers(),
    ...createPrismaTenantLifecycleHandlers(),
    ...createPrismaIngestionHandlers(),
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
