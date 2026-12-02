# ADR: Consolidación de Módulos Profundos, Cableado v2 y Blindaje Multi-Tenant

- **Estado:** Aprobado (Plan de Ejecución Arquitectónica sobre `HEAD 34ee2c9`)
- **Fecha:** 2026-12-02
- **Ámbito:** `agent/`, `packages/agent`, `packages/database`, `packages/ai-client`, `apps/web`, `scripts/check.mjs`, `.oxlintrc.jsonc`
- **Reporte visual asociado:** [architecture-review-2026-12-02.html](../architecture-review-2026-12-02.html)
- **Especificaciones relacionadas (se respetan sin reabrir):** [RLS_TENANT_ISOLATION_SPEC.md](./RLS_TENANT_ISOLATION_SPEC.md) · [DUTY_ENGINE_V2_SPEC.md](./DUTY_ENGINE_V2_SPEC.md) · [DOCUMENT_INGESTION_VLM_SPEC.md](./DOCUMENT_INGESTION_VLM_SPEC.md) · [MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md](./MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md) · [ADR_PHASE2_GRAPHRAG_SPEC.md](./ADR_PHASE2_GRAPHRAG_SPEC.md)

---

## 1. Contexto y Problema Arquitectónico

Una auditoría estructural sobre `tariffos-v3` (`HEAD 34ee2c9`) bajo los principios de **módulos profundos** (John Ousterhout, *A Philosophy of Software Design*) y **arquitectura hexagonal** evidenció dos patologías activas que los chequeos estáticos y suites unitarias actuales no detectaban:

1. **Falsa confianza por tests unitarios aislados y abuso de mocks (*mock blindness*):**
   - Cerca de **1.900 LOC** de motores v2 recién construidos (`duty-engine.ts` con `decimal.js`, `document-ingestion-pipeline.ts` con gate matemático y fallback VLM, y puertos de repositorio) pasan sus tests unitarios en aislamiento con **cero llamadores en producción**, mientras las rutas vivas siguen ejecutando implementaciones v1 con flotantes IEEE-754 sin redondear y extracción síncrona previa al chequeo de cuota.
   - Mocks sobre `db.forTenant` en tests unitarios ocultaron que `injectTenantArgs` anula en SQL todas las reglas compartidas `'GLOBAL'` de Tier 0 (`tenant_id IN ($1, 'GLOBAL') AND tenant_id = $1`).
   - La dispersión de seis puntos de entrada de clasificación dejó a `agent/tools/analyze_invoice_manifest.ts` clasificando manifiestos de hasta 25 ítems en Cloud **sin verificar cuota ni persistir `DecisionArtifact`**.
2. **Deuda estructural por recortes mecánicos de líneas (`<= 200` LOC):**
   - Para satisfacer el umbral de tamaño de archivo sin rediseñar seams de estado, se introdujeron módulos pasamanos (`Workspace*Slot.tsx`, `CanvasArtifactRenderer.tsx`) con interfaces de **21 a 38 propiedades** e inversión de Atomic Design (`molecules/` importando `organisms/*`), mientras conviven dos almacenes de mensajes y tres modelos de selección del Canvas que provocan pérdida de sellos y aprobación del expediente equivocado.

---

## 2. Decisiones Cerradas y Matriz de Prioridad

Se aprueba abordar los seis candidatos reordenados por **riesgo operativo en producción, seguridad multi-tenant y dependencias entre seams**, manteniendo intactas las decisiones de diseño ya cerradas en `DUTY_ENGINE_V2_SPEC.md`, `DOCUMENT_INGESTION_VLM_SPEC.md`, `MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md`, `RLS_TENANT_ISOLATION_SPEC.md` y `ADR_PHASE2_GRAPHRAG_SPEC.md`.

| Prioridad | Candidato | Categoría de Seam | Riesgo Activo que Resuelve | Decisión Arquitectónica |
| :---: | :--- | :--- | :--- | :--- |
| **P1** *(Crítico)* | **#1. Consolidar los 6 llamadores de clasificación y cortar `agent/ → ../../apps/web`** | `ports & adapters` · `in-process` | Bypass de cuota y `DecisionArtifact` en `analyze_invoice_manifest` (2–25 ítems); pérdida de `auditMeta` en stream; 3 cachés LLM incoherentes | Caso de uso puro en `packages/agent/src/application/` + ensamblador compartido en `packages/runtime` (`@tariffos/runtime`) + prohibición lint de imports `agent/ → apps/web`. |
| **P2** *(Alto riesgo funcional)* | **#2. Conectar motores v2 huérfanos y retirar código muerto v1** | `in-process` · `ports & adapters` | ~1.900 LOC v2 sin llamadores; `.toNumber()` sin redondeo en `duties.ts`; colisión `pre_gate_blocked` (contrabando vs. duda técnica); bypass del gate en Tier 1; PDF extraído antes de cuota | Enrutar todo por el caso de uso único hacia `duty-engine` v2 e ingesta diferida post-cuota; introducir `pending_merceology` antes de Tier 1 (con mapeo UI compatible desde 1C); borrar v1 y `prisma-repository-adapters.ts`. |
| **P3** *(Seguridad y escala)* | **#5. Profundizar el seam `db.forTenant` (RLS, `GLOBAL` y lotes)** | `local-substitutable` | Reglas `'GLOBAL'` anuladas en SQL; hasta 200 transacciones concurrentes sobre pool de 5 conexiones (`P2024`); `$queryRaw` y `db.forSystem()` expuestos | Soportar predicado `[tenantId, 'GLOBAL']` en lecturas autorizadas; escritura masiva por lotes dentro de 1 `$tenantTransaction` (`timeout: 15_000`); bloquear `$queryRaw` directo y `db.forSystem()` en rutas de usuario. |
| **P4** *(Integridad UX)* | **#3. Unificar estado Hilo/Canvas y proteger mutaciones frente a Eve** | `in-process` · `local-substitutable` | Aprobar desde una pestaña sella otro dictamen; siguiente turno de Eve pisa sellos y triajes; `BatchItemInspector` descarta ficha editada; ~950 LOC muertos | Módulo profundo único de sesión/Canvas con **overlay inmutable de mutaciones** indexado por `messageId`/`itemId` sobre el stream de Eve + retiro de ~950 LOC no-Eve. |
| **P5** *(Deuda técnica)* | **#4. Colapsar la cascada pasamanos `Workspace*Slot` (21–38 props)** | `in-process` | Editar 6 archivos por acción; `molecules/` importando `organisms/*`; doble pase de `deriveWorkspaceShellView` | Ejecutar **fusionado con #3**: eliminar los 4 `Workspace*Slot` exponiendo dos contextos estrechos limpios (`WorkspaceSession` y `CanvasActions`). |
| **P6** *(Higiene + parche)* | **#6. Módulo profundo de Administración, Codec de Planes y Pagos Offline** | `local-substitutable` · `ports & adapters` | `PATCH /api/admin/plans/[id]` borra 7 de las 14 claves leídas en `Plan.features` (`allowBatch`, `creditableDays`, `sortOrder`, etc.); pagos offline parten `globalThis` vs `localStorage` | **Parche inmediato (Fase 0)** al codec preservador (`{ ...rawJson, ...knownFields }`, 15 claves conocidas) y almacén offline; consolidación posterior de las 18 rutas `/api/admin/*` detrás de 2 adaptadores reales. |

---

## 3. Especificación y Criterios de Verificación por Candidato

### 3.1 Prioridad 1 (Candidato #1) — Ejecución Autorizada Única y Corte `agent/ → ../../apps/web`

- **Módulos involucrados:**
  - `agent/tools/{classify_item,analyze_invoice_manifest,enqueue_invoice_batch,calculate_duties,get_bcv_rate,search_tariff,verify_hs_code}.ts`
  - `agent/{model-resolver.ts,lib/tenant-auth.ts}` · `packages/ai-client/src/config.ts` · `apps/web/src/lib/admin/llm-settings.ts`
  - `apps/web/src/lib/agent/{authorized-classify,prisma-ports,envelope-builder,cloud-session}.ts` · `apps/web/src/app/api/classify-stream/route.ts` · `apps/web/src/lib/inngest/batch-executor.ts`
- **Fricción verificada:**
  1. Siete de diez herramientas de Eve importan rutas internas `../../apps/web/src/lib/*`, acoplando el bundler de Eve a archivos internos de Next.js.
  2. `analyze_invoice_manifest.ts` invoca `classifyInvoiceBatch` en modo Cloud sin `checkTenantQuota`, sin `resolvePipelineFlags`, sin `billingService.recordUsageDelta` y sin emitir `DecisionArtifact`.
  3. `/api/classify-stream/route.ts` duplica la orquestación sin pasar por `authorized-classify.ts`, omite `userId`/`countryCode` en auditoría y construye el sobre A2UI *antes* de persistir, perdiendo `auditMeta`.
  4. Tres módulos (`ai-client/config.ts`, `llm-settings.ts`, `agent/model-resolver.ts`) resuelven credenciales y `SystemSetting('ai.runtime_config')` con cachés en memoria separadas que no se invalidan entre sí, y tres resolutores de membresía divergen en el soporte de auto-provisión para `super_admin`.
- **Cambio aprobado (Topología de paquetes cerrada — Opción A):**
  1. **Dominio y aplicación puros en `@tariffos/agent` (`packages/agent/src/application/`):** aloja los puertos estrechos (`BillingQuotaPort`, `LlmRuntimeConfigPort`, `DecisionAuditPort`) y el caso de uso `executeAuthorizedClassification` (`1..N` líneas: validación de jurisdicción, cuota, flags, deduplicación única, ejecución del pipeline y mapeo A2UI con `approvalWorkflowMode` y `auditMeta`), manteniendo `@tariffos/agent` **100% libre de Prisma, facturación y Next.js**.
  2. **Ensamblador de infraestructura compartida en `packages/runtime` (`@tariffos/runtime`):** paquete delgado en el workspace (`packages/*` en `pnpm-workspace.yaml`) que depende únicamente de `@tariffos/agent`, `@tariffos/database`, `@tariffos/ai-client`, `@tariffos/shared-types`, `@tariffos/env` y `@tariffos/logger` (DAG acíclico), implementando los adaptadores Prisma/facturación/auditoría, la resolución de membresía/tenant (incluyendo `super_admin`) y la caché unificada de `SystemSetting('ai.runtime_config')` con invalidación inmediata. Tanto `agent/` (Eve CLI/worker, manteniendo `externalDependencies: ['@tariffos/database']` en `agent/agent.ts`) como `apps/web` consumen `@tariffos/runtime`.
- **Verificación / Test (Criterio de Aceptación):**
  - Test de integración sobre `executeAuthorizedClassification` + `@tariffos/runtime` demostrando que un tenant con cuota agotada o `allowBatch: false` recibe rechazo determinista tanto en consulta unitaria (`classify_item`) como en manifiesto de 2–25 líneas (`analyze_invoice_manifest`), y que en caso exitoso se persisten `UsageRecord` y `DecisionArtifact` con `auditMeta` presente en el sobre A2UI.
  - Test unitario/integración verificando que `saveLlmRuntimeConfig` y `resetLlmRuntimeConfig` invalidan de inmediato la resolución usada por Eve y Tier 2, y que `packages/agent` conserva **0 dependencias** hacia `@tariffos/database`.
  - Inclusión de `packages/runtime/src` y `agent/` en `OXLINT_CLEAN_DIRS` + `verifyWorkspacePackageOutputs` (`scripts/check.mjs`) y regla activa en `.oxlintrc.jsonc` que falla el build ante cualquier import hacia `apps/web` desde `agent/` o `packages/*`.

---

### 3.2 Prioridad 2 (Candidato #2) — Cableado de Motores v2 y Retiro de Duplicados v1

- **Módulos involucrados:**
  - `packages/agent/src/lib/pipeline/{duties,duty-engine,duty-valuation,orchestrator,merceological-hitl,a2ui-mapper}.ts`
  - `packages/agent/src/lib/document-ingestion/*` · `packages/agent/src/lib/merceology-gate/*` · `packages/agent/src/domain/ports/*`
  - `packages/shared-types/src/classification-line-payload.ts` · `apps/web/src/lib/inngest/{batch-file-extractor,batch-request-parser,batch-dispatch,persist-filing}.ts`
  - `apps/web/src/lib/agent/{prisma-repository-adapters,dynamic-hitl}.ts` · `apps/web/src/lib/realtime/*`
- **Fricción verificada:**
  1. `calculateCustomsDuties` (`duty-engine.ts`, 555 LOC v2) y `FiscalContextResolverPort` tienen **0 llamadores en producción**; `duties.ts` (v1) mantiene lógica duplicada y convierte `EngineDecimal` a `.toNumber()` sin `roundToPolicy` en montos intermedios y finales.
  2. `runDocumentIngestionPipeline` (`document-ingestion/*`, 487 LOC v2) y `StructuredExtractionPort` tienen **0 llamadores y 0 adaptadores**; `POST /api/batch` descarga y ejecuta extracción LLM/VLM síncrona *antes* de `checkTenantQuota` y descarta `storageKey` (dejando inalcanzable el modo diferido en Inngest desde HTTP).
  3. El **Merceology Sufficiency Gate** (`merceology-gate/*`) presenta tres defectos de cableado: (a) en `orchestrator.ts`, cuando `ports.fetchWebSpecs` está definido (valor por defecto en producción), `canUseTier1FastPath` corre *antes* del gate; (b) `hitl-payload.ts` emite `tierUsed: 'pre_gate_blocked'`, marcando mercancía ordinaria con descripción insuficiente como bloqueo de compliance/contrabando (`BLOCKED`); y (c) `evaluateMerceologyGate` carece de implementación sobre `NationalTariff` y `classification-line-payload.ts` aplana `questions[].options` a strings sueltos.
  4. `prisma-repository-adapters.ts` (77 LOC) no tiene llamadores ni tests y contiene stubs rotos (`persistClassifiedLines` nunca inserta `FilingLine`).
- **Cambio aprobado:**
  - Respetar íntegramente `DUTY_ENGINE_V2_SPEC.md`, `DOCUMENT_INGESTION_VLM_SPEC.md` y `MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md`, completando su cableado sobre el puerto único de P1:
    1. Delegar `duties.ts` / calculadora del Canvas / herramienta `calculate_duties` a `calculateCustomsDuties` (redondeando cada salida monetaria según `CurrencyPolicy`), implementar `FiscalContextResolverPort` sobre Prisma y persistir `calculationSnapshot`.
    2. Implementar `StructuredExtractionPort`, cablear `batch-file-extractor.ts` a `runDocumentIngestionPipeline`, y validar cuota en `POST /api/batch` *antes* de extraer, preservando `storageKey` + `deferExtraction: true` hacia Inngest.
    3. Ejecutar `runMerceologySufficiencyGate` siempre *antes* de `canUseTier1FastPath`, introducir `tierUsed: 'pending_merceology'` y estado `PENDING_MERCEOLOGY` separados de `'pre_gate_blocked'`, implementar `evaluateMerceologyGate` sobre candidatas reales de `NationalTariff` y conservar `questions[].options` en `ClassificationLinePayload`.
    4. **Compatibilidad puente obligatoria en el propio PR de Fase 1C (antes de Fase 2):** actualizar en el mismo commit todos los consumidores/switches de `tierUsed` y estado de línea (`packages/shared-types/src/classification-line-payload.ts`, `a2ui-mapper.ts`, `a2ui-batch-mapper.ts`, `orchestrator.ts`, `batch-executor.ts`, `batch-helpers.ts`, `persist-filing.ts`, `api/batch/[filingId]/route.ts`, `ai-quality-mapper.ts` y los badges/switches actuales en `DossierView`, `CanvasArtifactRenderer`, `BatchManifestTriageView` y `ThreadInlineCards`) para que `'pending_merceology'` / `'PENDING_MERCEOLOGY'` rendericen la ficha merceológica y el estado `needs_details` / `needs_review` sin caer jamás en un `default` roto, badge desconocido ni alerta de bloqueo legal.
    5. Eliminar `prisma-repository-adapters.ts`, `dynamic-hitl.ts` y los extractores/motores v1 reemplazados; limpiar `stepId` de `ProgressChannelPort` (cableando el canal elegido de punta a punta o retirando el adaptador sin uso).
- **Verificación / Test (Criterio de Aceptación):**
  - Suite de integración verificando que `DutyCalculatorView`, `calculate_duties` y el pipeline de lotes producen resultados idénticos desde `calculateCustomsDuties` sin flotantes IEEE-754 sin redondear y persisten `calculationSnapshot`.
  - Test HTTP sobre `POST /api/batch` confirmando que un tenant sin cuota recibe `402/429` con **0 llamadas** al extractor LLM/VLM, y que un lote con `storageKey` difiere la extracción al paso durable de Inngest.
  - Test del orquestador con `fetchWebSpecs` habilitado confirmando que un ítem ambiguo (ej. `"Tornillos M10x50"`) nunca escapa por Tier 1, retorna `tierUsed === 'pending_merceology'` (no `'pre_gate_blocked'`), preserva `options[]` clicables y mantiene `pnpm eval:classify --suite=traps` en $\ge 93\%$.

---

### 3.3 Prioridad 3 (Candidato #5) — Blindaje Multi-Tenant en `db.forTenant` (RLS, `GLOBAL` y Lotes)

- **Módulos involucrados:**
  - `packages/database/src/{tenant-extension,tenant-models,billing}.ts` · `packages/database/src/__tests__/{tenant-isolation,rls}.test.ts`
  - `apps/web/src/lib/agent/tier0-lookup.ts` · `apps/web/src/lib/inngest/persist-filing.ts` · `apps/web/src/app/api/workspace/threads/[id]/route.ts` · `.oxlintrc.jsonc`
- **Fricción verificada:**
  1. `injectTenantArgs` (`tenant-extension.ts`) envuelve toda lectura de modelos en `TENANT_SCOPED_MODELS` con `{ AND: [where, { tenantId }] }`, transformando la consulta de `tier0-lookup.ts` (`tenantId: { in: [tenantId, 'GLOBAL'] }`) en un predicado imposible para filas `'GLOBAL'`.
  2. `persistFilingLinesAndUsage` ejecuta `Promise.all(lines.map(() => tenantDb.filingLine.upsert(...)))` fuera de `$tenantTransaction`, abriendo hasta **200 transacciones interactivas concurrentes** (600 queries con `SET LOCAL ROLE` + `set_config`) contra un `pg.Pool({ max: 5 })` en serverless.
  3. `TenantDbClient` sigue exponiendo `$queryRaw` y `$executeRaw` sin acotar (ejecutados sobre el rol raíz con `BYPASSRLS`), y `apps/web/src/app/api/workspace/threads/[id]/route.ts` lee sesiones completas con `db.forSystem()` sin que `.oxlintrc.jsonc` lo impida.
- **Cambio aprobado:**
  - Enseñar a `tenant-extension.ts` el modo de lectura compartida `TENANT_OR_GLOBAL_READ_MODELS` (`CustomClassificationRule`: lecturas acotadas a `{ in: [tenantId, 'GLOBAL'] }`, escrituras estrictamente a `{ tenantId }`).
  - Extender `$tenantTransaction(fn, options?: { maxWait?: number; timeout?: number })` en `tenant-extension.ts` y envolver `persistFilingLinesAndUsage` en una única transacción con `timeout: 15_000` usando **escritura masiva por lotes** (`INSERT INTO ... ON CONFLICT DO UPDATE` vía SQL parametrizado en `tx` o reemplazo por bloques `createMany`), prohibiendo explícitamente `Promise.all(N × tx.filingLine.upsert(...))` dentro de la transacción interactiva (que serializaría 200 round-trips TCP en el mismo socket y rozaría el timeout por defecto de 5.000 ms entre Vercel y Supavisor).
  - Sombrear/bloquear `$queryRaw` y `$executeRaw` en `TenantDbClient` (lanzando error explícito en runtime y omitiéndolos del tipo público a favor de `$tenantQueryRaw`), migrar `billing.ts` y `threads/[id]/route.ts` a `db.forTenant(tenantId)`, y prohibir `forSystem` en rutas de usuario mediante regla lint/guardrail.
- **Verificación / Test (Criterio de Aceptación):**
  - **Test de integración contra PostgreSQL real sin mocks de `db.forTenant`** validando simultáneamente que: (a) `tier0-lookup` recupera una regla `'GLOBAL'` activa y la regla propia del tenant, (b) jamás recupera una regla de otro tenant, y (c) un `update`/`delete` desde un tenant no puede mutar filas `'GLOBAL'`.
  - Test de persistencia de lote con 200 líneas verificando que `base.$transaction` se abre exactamente **1 vez** y no agota un pool de `max: 5`.
  - Test en `tenant-isolation.test.ts` confirmando que `tenantDb.$queryRaw` falla cerrado y guardia estática en `pnpm check` bloqueando `db.forSystem()` en rutas no administrativas.

---

### 3.4 Prioridad 4 y 5 Fusionadas (Candidatos #3 + #4) — Sesión/Canvas Unificados con Overlay Inmutable y Eliminación de `Workspace*Slot`

> [!IMPORTANT]
> **Decisión de secuenciación:** Los candidatos **#3** y **#4** se ejecutan en un mismo movimiento cohesivo. Colapsar primero los `Workspace*Slot` sobre el estado fragmentado actual obligaría a reescribir los contextos al unificar Hilo y Canvas.

- **Módulos involucrados:**
  - Estado y mutaciones (#3): `apps/web/src/lib/workspace/{use-workspace-state,use-canvas-tabs,use-workspace-canvas-controller,canvas-pane-state,thread-mutations,eve-observer-sync}.ts`, `molecules/{EveRuntimeObserver,EveMessageItem}.tsx`, `organisms/{BatchItemInspector,RgiPathAndComparatorView,AssistantThreadSurface}.tsx`, `lib/workspace/{use-workspace-classification,classify-client,offline-*}.ts`.
  - Árbol pasamanos (#4): `templates/WorkspaceSplitShell.tsx`, `organisms/{WorkspaceMainBody,WorkspaceCanvasPane,EveThreadSurface,DossierView}.tsx`, `molecules/{WorkspaceCanvasSlot,WorkspaceSidebarSlot,WorkspaceThreadSlot,WorkspaceModalsSlot,CanvasArtifactRenderer}.tsx`, `lib/workspace/{use-workspace-shell-controller,use-workspace-hydration,use-workspace-process-actions}.ts`.
- **Fricción verificada:**
  1. `CanvasTabBar` actualiza `useCanvasTabs.activeKey` sin sincronizar `ws.selectedCanvasMsgId`; al pulsar **Aprobar** en la pestaña del Dictamen #1 se sella el Dictamen #2.
  2. `mergeSyncedMessagesIntoThread` conserva solo metadatos de autor y sobrescribe `m.envelope` con el resultado crudo de Eve en el siguiente turno, borrando `reviewStatus: 'approved'`, `approvalMeta` y confirmaciones de lote.
  3. `BatchItemInspector.tsx` ignora el argumento `updatedSheet` de `MerceologicalSheetCard.onSubmit`, descartando los 7 atributos editados; `RgiPathAndComparatorView` nunca recibe `onAdoptCandidate`; y ~950 LOC de la etapa pre-Eve (`AssistantThreadSurface`, `sendClassification`, `workspace/offline-*`) siguen montándose o viviendo sin uso.
  4. Cuatro `Workspace*Slot.tsx` y `CanvasArtifactRenderer.tsx` en `molecules/` importan `organisms/*` y reenvían entre 21 y 38 props sin ocultar decisiones.
- **Cambio aprobado:**
  - Diseñar un único módulo profundo de estado de sesión y Canvas donde la pestaña activa sea la **única fuente de verdad** del `messageId` y artefacto seleccionado, parseando los mensajes de Eve una sola vez por turno y aplicando encima un **overlay inmutable de mutaciones del operador** indexado por `messageId` / `itemId` (sellos, `approvalMeta`, fichas merceológicas editadas, candidatos adoptados y líneas de lote confirmadas).
  - Soportar múltiples lotes activos indexados por `filingId` en lugar de un único `activeJob` singleton, y retirar los ~950 LOC muertos de `AssistantThreadSurface`, `classify-client` y `workspace/offline-*`.
  - En el mismo paso, eliminar los 4 `Workspace*Slot` pasamanos, exponer dos contextos estrechos (`WorkspaceSessionContext` y `CanvasActionsContext`) consumidos directamente por las vistas hoja (`<= 200` LOC reales por cohesión) y corregir todas las inversiones `molecules → organisms`.
- **Verificación / Test (Criterio de Aceptación):**
  - Test determinista sobre el modelo de sesión/Canvas (sin mocks de múltiples hooks) demostrando: (a) abrir 2 dictámenes en pestañas, activar la pestaña #1 y aprobar sella exclusivamente #1; (b) emitir un nuevo turno de Eve después de sellar un dictamen y editar los 7 campos de `MerceologicalSheetCard` conserva intactos el sello y la ficha; y (c) adoptar un candidato alternativo desde `RgiPathAndComparatorView` actualiza el overlay activo.
  - Guardrail estático en `scripts/lib/repo-guardrails.mjs` (`pnpm check`) que prohíbe a `components/**/molecules/*` importar desde `organisms/` o `templates/`, más regresión completa en Playwright (`canvas-multi-tabs`, `batch-triage-keyboard`, `canvas-workflows`).

---

### 3.5 Prioridad 6 (Candidato #6) — Codec de Planes, Pagos Offline y Seam de Administración

- **Módulos involucrados:**
  - `apps/web/src/app/api/admin/plans/[id]/route.ts` · `apps/web/src/app/api/admin/**/route.ts` (18 rutas)
  - `apps/web/src/lib/admin/{http-helpers,offline-store,admin-fetch}.ts` · `apps/web/src/lib/funnel/{billing-port,billing-local-store}.ts`
  - `apps/web/src/components/admin/organisms/{AdminBillingPageClient,RecordManualPaymentModal}.tsx`
- **Fricción verificada:**
  1. **Bug crítico de pérdida de datos en `Plan.features` JSON (verificado contra `schema.prisma:141-157`):** el modelo Prisma `Plan` **no tiene columna `sortOrder`**; las 14 propiedades leídas por `extractPlanFeaturesMeta` (`displayName`, `annualPriceUsd`, `annualOnly`, `oneTimeOnly`, `customPricing`, `allowBatch`, `unlimited`, `internalOnly`, `creditableDays`, `maxUsers`, `sortOrder`, `isPublic`, `isArchived`, `items`) viven dentro de `Plan.features` JSON, mientras `PATCH /api/admin/plans/[id]` escribe 8 propiedades (7 de esas 14 más una 15.ª clave conocida, `monthlyPriceUsd`), **destruyendo 7 de las 14 claves leídas**: `allowBatch`, `creditableDays`, `oneTimeOnly`, `customPricing`, `unlimited`, `internalOnly` y `sortOrder`.
  2. **Split-brain offline en pagos:** `RecordManualPaymentModal` hace `POST /api/admin/billing/payments` (escribiendo en `globalThis.__tariffosOfflineAdminState` en servidor), mientras `AdminBillingQueue` usa `createBillingActivationAdapter` leyendo `window.localStorage` en el navegador.
  3. Dieciocho rutas `/api/admin/*` repiten en línea `if (!isCloudModeEnabled()) { ... } else { prisma.$transaction(...) }`.
- **Cambio aprobado:**
  - **Fase 0 (Parche inmediato):** Extraer un codec bidireccional único (`parsePlanFeatures` / `serializePlanFeatures`) en `plans/route.ts` y `plans/[id]/route.ts` que tipifique explícitamente las **15 claves conocidas** (`14` de `extractPlanFeaturesMeta` + `monthlyPriceUsd`), haga **merge no destructivo preservando claves desconocidas/futuras** (`{ ...existingRawJsonObject, ...parsedKnownFields }`) y retorne `mapCloudPlan(updated)`, además de hacer que la cola administrativa consulte `/api/admin/billing/payments` de forma uniforme en modo offline y Cloud.
  - **Fase 3 (Consolidación evolutiva):** Encapsular operaciones administrativas y auditoría obligatoria detrás de un seam con dos adaptadores reales (`PrismaAdminStore` e `InMemoryAdminStore`), desacoplando `admin` de `funnel/billing-port`.
- **Verificación / Test (Criterio de Aceptación):**
  - Test `route.test.ts` sobre `PATCH /api/admin/plans/[id]` verificando preservación íntegra por propiedad de las **15 claves conocidas** más cualquier clave adicional preexistente (`customFutureFlag: true`, sin asertar `Object.keys(features).length` fijo) al actualizar precio o alternar `isArchived` en planes `pilot` y `enterprise`.
  - Test de integración de facturación administrativa verificando que un pago manual registrado en modo offline aparece inmediatamente en `AdminBillingQueue` y puede aprobarse/rechazarse contra el mismo almacén.

---

## 4. Secuencia de Ejecución Aprobada (Roadmap por Dependencias)

```mermaid
%%{init: {'themeVariables': {'fontSize': '16px'}, 'flowchart': {'nodeSpacing': 35, 'rankSpacing': 45, 'padding': 16}}}%%
flowchart TD
  P0["Fase 0 · Parche Rápido (~30 min)<br/>Codec preservador Plan.features (15 claves + passthrough) + Pagos Offline (#6)"]
  B1["Fase 1A · Backend #1<br/>executeAuthorizedClassification (agent) + @tariffos/runtime + Corte agent/ → apps/web"]
  B2["Fase 1B · Datos #5<br/>Blindaje db.forTenant (GLOBAL, bulk upsert 1 tx 15s, bloqueo $queryRaw/forSystem)"]
  B3["Fase 1C · Motores #2<br/>Cableado v2 + pending_merceology con puente UI compatible + Borrado v1"]
  F1["Fase 2 · Frontend Fusionado (#3 + #4)<br/>Sesión/Canvas con Overlay Inmutable + Retiro de Workspace*Slot y ~950 LOC no-Eve"]
  A1["Fase 3 · Higiene Admin (#6 completo)<br/>Seam AdminStore (Prisma + In-Memory) en 18 rutas"]

  P0 --> B1 --> B2 --> B3 --> F1 --> A1
```

### Reglas de Ejecución para Cada Fase
1. **TDD estricto (Red → Green → Refactor):** cada fase arranca escribiendo el test de integración o de estado indicado en su bloque **Verificación / Test** que falla reproduciendo el bug real antes de tocar código productivo.
2. **Cero seams hipotéticos:** todo puerto introducido o conservado debe contar con al menos dos consumidores/adaptadores reales (producción + adaptador determinista en-memoria/offline o test sin mocks de infraestructura).
3. **Gates obligatorios al cerrar cada PR:** `pnpm check` (`tsc` + `oxlint` + tamaño de módulo + guardrails de arquitectura + Vitest), `pnpm check:db` si se toca `packages/database`, y `pnpm eval:classify` (`golden` + `traps`) al cerrar las Fases `1A` y `1C`.
