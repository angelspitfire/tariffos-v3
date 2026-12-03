import type { SkuPrecedentRecord } from '@tariffos/agent';
import {
  findTenantSkuPrecedent as findTenantSkuPrecedentImpl,
  type QueryEmbeddingFn,
} from '@tariffos/runtime';
import { searchProductMasterSemantic } from './product-master-embedding';

export async function findTenantSkuPrecedent(
  tenantId: string,
  skuOrDesc: string,
  embedQueryFn?: QueryEmbeddingFn,
): Promise<SkuPrecedentRecord | null> {
  return findTenantSkuPrecedentImpl(
    tenantId,
    skuOrDesc,
    embedQueryFn,
    searchProductMasterSemantic,
  );
}
