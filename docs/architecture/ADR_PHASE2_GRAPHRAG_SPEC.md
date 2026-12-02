# ADR Fase 2: GraphRAG Híbrido de 2 Capas sobre Prisma `multiSchema` + `pgvector`

- **Estado:** Aprobado (v2.1 — Cerrado para ejecución)
- **Fecha:** 2026-12-02
- **Ámbito:** `packages/database`, `packages/agent`, `apps/web` (`prisma-ports`, `inngest`, `eval:classify`)
- **Referencias relacionadas:** [RLS_TENANT_ISOLATION_SPEC.md](./RLS_TENANT_ISOLATION_SPEC.md), [DUTY_ENGINE_V2_SPEC.md](./DUTY_ENGINE_V2_SPEC.md), [DOCUMENT_INGESTION_VLM_SPEC.md](./DOCUMENT_INGESTION_VLM_SPEC.md)

---

## 1. Contexto y Decisión Arquitectónica

El pipeline actual de `tariffos-v3` ya cuenta con búsqueda híbrida real (`pgvector` sobre `TariffNodeEmbedding` + FTS español sobre `NationalTariff` + fusión RRF), expansión de subpartidas hermanas RGI 6 (`sibling-expansion.ts`) y filtro determinista de Notas Legales por capítulo/sección. Sin embargo, al avanzar hacia Fase 2 existen dos límites estructurales que la similitud de texto por sí sola no resuelve:

1. **Saltos normativos transversales (RGI 1):** Notas Legales que excluyen mercancías y redirigen a otro Capítulo o Sección (ej. Nota 2 Secc. XV o Nota 1g Secc. XVI) requieren inyectar candidatas y notas de las ramas destino antes del razonamiento LLM.
2. **Expediente operativo multi-documento y memoria contextual:** cruzar `INVOICE`, `TECH_SHEET`, `IMAGE`, `BL`, `PACKING_LIST`, notas de analistas y precedentes por `Client + Supplier + SKU` para enriquecer especificaciones merceológicas y detectar discrepancias antes de clasificar.

### Decisión
Evolucionar el RAG hacia un **GraphRAG Híbrido de 2 Capas** (*Capa Normativa* + *Capa Operativa del Expediente*), ejecutado **100% sobre PostgreSQL/Supabase con Prisma `multiSchema` (`schemas = ["public", "filings", "graph"]`) + `pgvector`**, orquestado por **Inngest v4** y desacoplado detrás de puertos opcionales (`GraphRetrievalPorts`) en `@tariffos/agent`.

**Qué se conserva 100% determinista (no se reemplaza):**
- Composición ancestral del arancel (`packages/database/src/arancel-tree.ts`)
- Validación cerrada dígito a dígito (`packages/agent/src/lib/pipeline/tariff-validator.ts`)
- Motor de cálculo tributario (`packages/agent/src/lib/pipeline/duties.ts`)
- Auditoría inmutable (`DecisionArtifact` y `FilingStatusEvent`)

### Decisiones Cerradas
| Decisión | Elección Aprobada | Justificación |
| :--- | :--- | :--- |
| **Motor Fase 2.2** | **Prisma `multiSchema` (`graph`) nativo + `pgvector`** (se descartan `@nicia-ai/typegraph` / Drizzle y `@typegraph-ai/sdk`) | Ontología operativa cerrada de 1–2 hops. Un único ORM, una sola migración, un solo pool Supavisor en Vercel Serverless, cero extracción "caja negra" y compatibilidad directa con `pnpm check:db`. |
| **Prioridad Documental (Fase 2.2)** | **Sprint 1:** `INVOICE + TECH_SHEET (+ IMAGE)`<br>**Sprint 2:** `BL + PACKING_LIST` | `TECH_SHEET` e `IMAGE` resuelven ambigüedad merceológica y mueven directamente `pnpm eval:classify`. `BL + PACKING_LIST` aportan auditoría logística/SIDUNEA sin alterar normalmente los 10 dígitos NCM. |
| **NESA y Resoluciones SENIAT** | **Fase 2.1b** (arrancar Fase 2.1 solo con Notas Legales de Sección, Capítulo y Subpartida) | Las Notas Legales de los Decretos 4.944 y 5.198 son cortas e imperativas. Las NESA contienen miles de ejemplos ilustrativos que disparan falsos positivos si no se calibran aparte con menor peso normativo. |

---

## 2. Arquitectura General (2 Capas en PostgreSQL)

```mermaid
flowchart TB
  subgraph ClientLayer["apps/web (Next.js 16 + Vercel Serverless)"]
    UI["Chat + Canvas + Batch UI"]
    Inngest["Inngest v4 Workflows"]
  end

  subgraph CoreAgent["packages/agent (Hexagonal Core)"]
    Orch["Orchestrator RGI 1→6"]
    Ports["PipelinePorts + GraphRetrievalPorts"]
    Val["tariff-validator + duties (Determinista)"]
  end

  subgraph Postgres["Supabase PostgreSQL + pgvector (Unico Pool Prisma)"]
    subgraph PublicSchema["Schema: public (Prisma + RLS)"]
      Tx["Filing, FilingLine, FileMetadata, Client, DecisionArtifact"]
      Norm["NationalTariff, TariffNodeEmbedding, LegalKnowledgeChunk, LegalCrossReference"]
    end
    subgraph GraphSchema["Schema: graph (NO expuesto en PostgREST)"]
      OpGraph["DossierEntity, DossierEdge, ItemEvidenceSpec, DossierDiscrepancy"]
    end
  end

  UI --> Orch
  Orch --> Ports
  Ports --> Norm
  Ports --> OpGraph
  Orch --> Val
  Inngest -->|"Ingesta Normativa (Decretos 4.944 / 5.198)"| Norm
  Inngest -->|"VLM/OCR + Entity Resolution + Discrepancias"| OpGraph
  Inngest -->|"Persistencia ACID"| Tx
```

---

## 3. Ontología del Grafo

### 3.1 Capa Normativa (`public`, compartida y de solo lectura en clasificación)

```mermaid
flowchart LR
  Sec["Section (SEC-XVI)"] -->|CONTAINS| Cap["Chapter (84)"]
  Cap -->|CONTAINS| Part["Heading (84.81)"]
  Part -->|CONTAINS| Sub["Subheading (8481.80)"]
  Sub -->|CONTAINS| Leaf["NationalLeaf (8481.80.92.00)"]

  Note["LegalNote (Decreto 4.944 / 5.198)"] -->|APPLIES_TO| Cap
  Note -->|EXCLUDES| Concept["Concept (Ej. partes de uso general)"]
  Note -->|"REDIRECTS_TO (1..N destinos)"| TargetA["Chapter 73 / 74 / 76"]
  Note -->|"REDIRECTS_TO (1..N destinos)"| TargetB["Chapter 39 / Heading 87.08"]

  Leaf -->|REQUIRES_PERMIT| Permit["PermitType (SENCAMER/CONATEL)"]
  Exemp["ExemptionRule (Decreto)"] -->|EXEMPTS| Leaf
```

**Modelo `LegalCrossReference` (Prisma `public`):**
- Campos: `id`, `countryCode`, `sourceChunkId` (FK a `LegalKnowledgeChunk`), `relationType` (`EXCLUDES` | `REDIRECTS_TO` | `PARTS_RULE` | `DEFINES` | `SEE_ALSO`), `targetScope` (`SECTION` | `CHAPTER` | `HEADING` | `SUBHEADING`), `targetHsPrefix`, `conditionText`, `conditionHash`, `confidence`, `verifiedByHuman`, `validFromDate`, `validToDate`, `isDerogated`.
- **Constraint de idempotencia:** `@@unique([sourceChunkId, relationType, targetScope, targetHsPrefix, conditionHash])` para re-ejecutar el extractor de Inngest sin duplicar aristas y permitir múltiples destinos por `sourceChunkId`.
- **Índices compuestos:** `@@index([countryCode, isDerogated, validFromDate])` y `@@index([sourceChunkId])`.
- **Cascada de derogación:** `derogation.ts` propaga `isDerogated = true` y `validToDate` sobre `LegalCrossReference` al derogar un decreto.
- **Resolución de `SECTION` sin `LIKE`:** helper puro `resolveTargetChapters(targetScope, targetHsPrefix)` en `packages/database/src/arancel-tree.ts` traduciendo `"SEC-I".."SEC-XXI"` a arreglos exactos de capítulos de 2 dígitos (`SEC-XV` → `["72", ..., "83"]`) para filtrar con `LEFT(hs_code, 2) = ANY($chapters)` (o `BETWEEN`) sobre índice B-tree junto con HNSW/GIN.

### 3.2 Capa Operativa del Expediente (`graph`, aislada por `tenantId`)

```mermaid
flowchart TD
  Client["Client (tenantId, taxId)"] -->|HAS_FILING| Filing["Filing (tenantId, graphSyncState)"]
  Filing -->|HAS_DOC| Inv["Document: INVOICE"]
  Filing -->|HAS_DOC| TS["Document: TECH_SHEET"]
  Filing -->|HAS_DOC| Img["Document: IMAGE"]
  Filing -->|HAS_DOC| BL["Document: BL (Sprint 2)"]
  Filing -->|HAS_DOC| PL["Document: PACKING_LIST (Sprint 2)"]

  Filing -->|HAS_LINE| Line["FilingLine (tenantId, canonicalSku)"]
  Line -->|SUPPLIED_BY| Sup["Supplier (tenantId, normalizedName)"]
  Line -->|EVIDENCED_BY| Inv
  Line -->|EVIDENCED_BY| TS
  Line -->|EVIDENCED_BY| Img
  Line -->|HAS_SPEC| Spec["ItemSpec (value, unit, sourceFileId, confidence)"]
  Line -->|DISCUSSED_IN| NoteA["AnalystNote (userId, timestamp)"]

  Inv -->|"CONTRADICTS (affectsClassification: true)"| TS
  BL -->|"CONTRADICTS (affectsClassification: false)"| PL

  Line -->|CLASSIFIED_AS| Dec["ClassificationDecision (status, approvedAt)"]
  Dec -.->|"ASSIGNS_HS (puente unidireccional)"| HS["NationalLeaf (Capa Normativa)"]
  Dec -.->|"JUSTIFIED_BY (chunkIds)"| LNote["LegalKnowledgeChunk (Capa Normativa)"]
```

---

## 4. Ingesta Durable (Inngest v4), Entity Resolution e Inmutabilidad Forense

1. **Curaduría normativa determinista (Fase 2.1):** `extract-legal-cross-references` extrae aristas Zod desde las Notas Legales cargadas (Decretos 4.944 y 5.198); un script de revisión en lote permite auditar el universo finito de notas y fijar `verifiedByHuman = true` desde el día 1.
2. **Sincronización sin condiciones de carrera (Fase 2.2):** cada `Filing`/`BatchJob` expone `graphSyncState: 'NONE' | 'PENDING' | 'READY' | 'DEGRADED'`. Cuando se adjuntan documentos nuevos o corre un lote, el workflow espera `READY` antes de invocar `orchestrator-tier2.ts`. `DecisionArtifact` registra siempre `contextStatus: 'ENRICHED' | 'NO_DOCS' | 'FALLBACK_TIMEOUT'`.
3. **Filtro anti-SKU basura:** no se fusionan ítems históricos si el SKU tiene `length < 4`, son solo dígitos secuenciales (`001`) o tokens genéricos (`ITEM-1`, `S/N`, `N/A`, `SAMPLE`); además se exige similitud semántica de descripción `>= 0.80` sobre `pgvector`.
4. **Discrepancias merceológicas vs. logísticas:** `affectsClassification: true` (material, potencia, función) bloquea Tier 0 y alerta al RGI LLM; `affectsClassification: false` (bultos/peso entre `BL` y `PACKING_LIST`) se emite como alerta SIDUNEA/despacho sin bloquear la clasificación NCM.
5. **Retracción lógica forense:** al reemplazar o eliminar un `FileMetadata`, las aristas dependientes se invalidan lógicamente (`retractedAt`, `retractedReason`) y las lecturas activas filtran `WHERE retracted_at IS NULL`, preservando la trazabilidad histórica de `DecisionArtifact`.

---

## 5. Flujo de Recuperación GraphRAG y Presupuesto de Contexto

```mermaid
sequenceDiagram
  participant O as Orchestrator (packages/agent)
  participant OG as OperationalGraphPort
  participant NG as NormativeGraphPort
  participant LLM as Tier 2 RGI LLM
  participant Val as tariff-validator + duties

  O->>OG: 1. getDossierItemContext(tenantId, filingId, lineId)
  OG-->>O: syncStatus + EnrichedSpecs + Discrepancies + Precedents

  alt Gate Tier 0 (0 discrepancias merceologicas med/high AND 0 chunks JUSTIFIED_BY derogados a calculationDate)
    O->>Val: Verificar hsCode + recalcular duties.ts y permisos frescos a calculationDate
    Val-->>O: Tier 0 Hit (tributos/permisos frescos + DecisionArtifact)
  else Requiere Clasificacion RGI
    O->>NG: 2. retrieveNormativeSubgraph(countryCode, enrichedQuery, calculationDate)
    Note over NG: A) Hibrido inicial (Vector + FTS + RRF)<br/>B) Hermanas RGI 6 + Notas Secc/Cap RGI 1<br/>C) Salto 1-hop REDIRECTS_TO: busqueda hibrida FILTRADA a calculationDate<br/>(resolveTargetChapters -> Top 4 por rama + Notas destino + residuales RGI 6)<br/>D) Poda por presupuesto de tokens
    NG-->>O: PrunedSubgraph (origen + destino + notas origen/destino + conditionText)
    O->>LLM: 3. runRgiReasoning (exige verificar conditionText antes de saltar)
    LLM-->>O: RgiModelOutput + citedGraphPath
    O->>Val: 4. auditTariffAgainstOfficialSchedule + calculateDuties(calculationDate)
    Val-->>O: ClassificationLinePayload + DecisionArtifact (contextStatus + subgrafo)
  end
```

### Reglas Duras de Recuperación
- **Gate Tier 0 Hit:** exige (1) cero discrepancias `medium`/`high` con `affectsClassification: true`, (2) cero `justifiedByChunkIds` derogados o vencidos respecto a `calculationDate`, y (3) ejecución obligatoria de `duties.ts` + consulta fresca de permisos/exenciones a `calculationDate`.
- **Salto `REDIRECTS_TO` (1 hop):** ejecuta `searchFilteredTariffBranch` filtrado por vigencia a `calculationDate` (`isDerogated = false`) y `resolveTargetChapters(...)` (Top 4 por rama, máx. 2 destinos), inyecta las **Notas Legales del capítulo/sección destino** dentro del presupuesto de 16 chunks, y aplica la **reserva obligatoria de hermanas/residuales RGI 6** (`"Los demás"` / `.90` / `.99`) cuando una partida redirigida entra al Top de candidatas.
- **Verificación de `conditionText`:** el prompt RGI 1 exige comprobar explícitamente `conditionText` antes de adoptar una rama `REDIRECTS_TO`.

---

## 6. Contratos Hexagonales (`GraphRetrievalPorts`) y Seguridad Multi-Tenant

```typescript
export interface EnrichedSpecValue {
  value: string | number;
  unit?: string; // 'W' vs 'kW', 'kg', 'V', '% algodón'
  sourceFileId: string;
  sourceDocType: 'TECH_SHEET' | 'IMAGE' | 'INVOICE' | 'PACKING_LIST' | 'ANALYST_NOTE';
  confidence: number;
}

export interface DossierItemContext {
  syncStatus: 'READY' | 'PENDING' | 'DEGRADED';
  enrichedSpecs: Record<string, EnrichedSpecValue>;
  evidenceRefs: Array<{ fileId: string; docType: string; excerpt: string }>;
  discrepancies: Array<{
    field: string;
    severity: 'low' | 'medium' | 'high';
    affectsClassification: boolean;
    detail: string;
  }>;
  contextualPrecedents: Array<{
    hsCode: string;
    confidence: number;
    matchedBy: 'client_supplier_sku' | 'supplier_spec' | 'analyst_override';
    sourceFilingId: string;
    approvedAt: Date;
    justifiedByChunkIds: string[];
    analystNote?: string;
  }>;
}

export interface NormativeRedirectEdge {
  sourceChunkId: string;
  sourceNoteRef: string;
  relationType: 'EXCLUDES' | 'REDIRECTS_TO' | 'PARTS_RULE';
  targetScope: 'SECTION' | 'CHAPTER' | 'HEADING' | 'SUBHEADING';
  targetHsPrefix: string;
  conditionText: string;
  verifiedByHuman: boolean;
}

export interface GraphRetrievalPorts {
  getDossierItemContext?: (
    tenantId: string,
    filingId: string,
    lineId: string,
  ) => Promise<DossierItemContext | null>;

  getNormativeCrossReferences?: (
    countryCode: string,
    hsPrefixes: string[],
    calculationDate: Date,
  ) => Promise<NormativeRedirectEdge[]>;

  searchFilteredTariffBranch?: (
    countryCode: string,
    targetScope: NormativeRedirectEdge['targetScope'],
    targetHsPrefix: string,
    enrichedQuery: string,
    calculationDate: Date,
    limit?: number,
  ) => Promise<TariffCandidateRecord[]>;
}
```

### Doble Blindaje Multi-Tenant (PostgREST + `BYPASSRLS`)
1. **Perímetro PostgREST:** el schema `graph` **no se expone** en `Exposed schemas` de Supabase (bloqueo total para `anon`/`authenticated`), y toda tabla en `public` mantiene RLS deny-by-default validado con `pnpm check:db` + `get_advisors`.
2. **Capa de Repositorio (`prisma-ports` / `db.forTenant`):** exige `tenantId` no vacío por construcción en cada query operativa y prohíbe traversals inversos (`NationalLeaf → Dossier`) sin `WHERE tenant_id = $tenantId`. `graph-tenant-isolation.test.ts` verifica ambas capas y el bloqueo explícito del puente normativo (`TenantA → HS_8504 ← TenantB` retorna 0 nodos ajenos).

---

## 7. Orden de Ataque — Fase 2.1 (Primer PR)

1. **Base de datos (`packages/database`):**
   - Agregar `LegalCrossReference` con `@@unique([sourceChunkId, relationType, targetScope, targetHsPrefix, conditionHash])` e índices `(countryCode, isDerogated, validFromDate)` y `(sourceChunkId)`.
   - Actualizar en cascada dentro de `packages/database/src/derogation.ts`.
   - Implementar helper puro `resolveTargetChapters(targetScope, targetHsPrefix)` en `packages/database/src/arancel-tree.ts` (`"SEC-I".."SEC-XXI"` → capítulos de 2 dígitos) con cobertura TDD.
2. **Ingesta y curaduría (`apps/web/src/lib/inngest` + scripts):**
   - Paso `extract-legal-cross-references` con salida estructurada Zod sobre Notas de Sección, Capítulo y Subpartida (Decretos 4.944 y 5.198).
   - Script de revisión/aprobación en lote para marcar `verifiedByHuman = true`.
3. **Puertos y Orquestador (`packages/agent` + `apps/web`):**
   - Extender `packages/agent/src/lib/pipeline/types.ts` con `GraphRetrievalPorts`.
   - Implementar `getNormativeCrossReferences` y `searchFilteredTariffBranch` en `apps/web/src/lib/agent/prisma-ports.ts`.
   - Integrar salto 1-hop + notas destino + residuales RGI 6 + verificación de `conditionText` en `packages/agent/src/lib/pipeline/orchestrator-tier2.ts`.
4. **Gate A/B (`pnpm eval:classify`):**
   - Correr el Golden Set actual (cero regresión en ítems directos + delta de latencia/tokens) más minibatería focalizada en exclusiones RGI 1 (partes de uso general Secc. XV/XVI, plásticos Cap. 39 vs. máquinas Cap. 84/85, instrumentos Cap. 90 vs. partes mecánicas).

## 8. Subfases Posteriores
- **Fase 2.1b:** Ingesta calibrada de NESA y resoluciones anticipadas SENIAT.
- **Fase 2.2:** Schema `graph` en Prisma `multiSchema` + workflow `sync-dossier-graph` (Sprint 1: `INVOICE + TECH_SHEET + IMAGE`; Sprint 2: `BL + PACKING_LIST`).
- **Fase 2.3:** Persistencia de `evidenceSubgraph` en `DecisionArtifact`, herramientas de copiloto (`get_case_map`, `find_client_precedents`, `check_normative_impact`) y Mapa de Evidencia interactivo en el Canvas.
