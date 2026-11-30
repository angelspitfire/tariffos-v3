# TariffOS v3 — Sugerencias de Arquitectura (Archivo Vivo)

- **Última actualización:** 2026-11-29 (verificado contra código en `@tariffos/database` y `@tariffos/agent`)
- **Documentos relacionados:** [STACK_AND_ARCHITECTURE.md](./STACK_AND_ARCHITECTURE.md) · [PRODUCT_EXPANSION_AND_AGENT_STRATEGY.md](./PRODUCT_EXPANSION_AND_AGENT_STRATEGY.md)

> [!NOTE]
> **Reglas de actualización (Archivo Vivo)**
> 1. Este documento registra bugs/riesgos arquitectónicos verificados (`P0`) y mejoras evolutivas (`P1`/`P2`) antes de convertirse en tareas de ejecución en [PENDING_BACKLOG.md](../PENDING_BACKLOG.md).
> 2. Estados: `[ ]` Abierto · `[~]` En evaluación / parcial · `[x]` Implementado (indicar fecha y commit) · `[-]` Descartado (indicar motivo).
> 3. Cada ítem debe indicar **verificación en código**, **qué problema resuelve** y **cuándo conviene hacerlo**.

---

## P0 — Bugs y Riesgos Activos Verificados en Código

### 1. Prisma 7 hace bypass de RLS (no inyecta `app.current_tenant` ni usa Client Extension)
- **Estado:** `[~]` Parcialmente cerrado (`2026-11-29`) — rol `tariffos_app` y `public.current_tenant_id()` verificados **activos en Supabase en vivo** (`avlmnfillieppgqjmawk`), y `db.forTenant` / `getTenantClient` implementados en `@tariffos/database`; falta migrar los callers multi-tenant de `apps/web` (hoy **12** archivos usan `getTenantClient`/`db.forTenant` vs **84** que aún importan `prisma` directo) y agregar regla `oxlint` en rutas de usuario.
- **Verificación en código (`packages/database/src/client.ts`):**
  - `initializePrisma()` crea un `pg.Pool` único con `DATABASE_URL`.
  - `getTenantClient(_tenantId: string)` (líneas 108–110) ignora `_tenantId` y devuelve el `prisma` global sin `$extends` ni `SELECT set_config('app.current_tenant', ...)`.
  - El aislamiento multi-tenant en Prisma depende hoy al 100% de predicados manuales `where: { tenantId }` en cada query; si un endpoint o servicio olvida ese filtro, las 44 políticas RLS de Postgres no lo detienen desde Prisma.
- **Propuesta:**
  - Encapsular Prisma con `db.forTenant(tenantId)` usando `Prisma.$extends` + rol `tariffos_app` (`NOBYPASSRLS`) + `SET LOCAL ROLE` / `set_config('app.current_tenant', tenantId, true)` transaccional, más `$tenantQueryRaw` para `pgvector` y `db.forSystem()` restringido por `oxlint`.
  - Verificar que `DATABASE_URL` en serverless/Inngest apunte a **Supavisor Transaction Mode (puerto `6543`)** y dejar conexión directa (`5432`) solo para migraciones.
  - **Especificación detallada:** ver [RLS_TENANT_ISOLATION_SPEC.md](./RLS_TENANT_ISOLATION_SPEC.md).
- **Cuándo hacerlo:** Prioritario antes de escalar tráfico B2B multi-tenant o abrir nuevos endpoints.

---

### 2. `dutyEngine` usa `number` IEEE 754 y carece de vigencia temporal (`calculationDate`)
- **Estado:** `[ ]` Riesgo activo (`P0` Precisión Fiscal y Reproducibilidad)
- **Verificación en código (`packages/agent/src/lib/pipeline/duties.ts` y `duty-types.ts`):**
  - Toda la aritmética usa `number` nativo de JavaScript (`Math.round(value * factor) / factor`). En `calculateFullDuties()`, los montos intermedios y finales (`adValoremAmount`, `vatAmount`, `landedCost`, `localLandedCost`) ni siquiera se redondean de forma uniforme, exponiendo imprecisiones de punto flotante IEEE 754.
  - `DutyEngineInput` recibe `exchangeRate: number` suelto, pero **no** recibe `calculationDate` para cruzar vigencias (`effectiveFrom` / `effectiveTo`) de decretos arancelarios, exoneraciones o tasa BCV histórica.
- **Propuesta:**
  - Migrar los cálculos monetarios de `duties.ts` a aritmética decimal exacta (`decimal.js` con instancia `Decimal.clone({ precision: 34 })` y `DecimalString` validado por Zod v4) mediante un **Rule-Driven Tax Pipeline** agnóstico por jurisdicción.
  - Parametrizar `calculationDate` explícita, `JurisdictionScheduleSnapshot`, `ExchangeRateSnapshot` y `FiscalContextResolverPort` para reproducibilidad legal histórica, y persistir `calculationSnapshot` inmutable al aprobar HITL / cerrar expedientes.
  - **Especificación detallada:** ver [DUTY_ENGINE_V2_SPEC.md](./DUTY_ENGINE_V2_SPEC.md).
- **Cuándo hacerlo:** Antes de habilitar auditoría histórica, reportes fiscales oficiales o pre-llenado de DUA/DAM.

---

## P1 — Desacoplamiento para Escalado y Nuevos Dominios

### 3. Encapsular acceso a datos de nuevos módulos detrás de Puertos / Repositorios
- **Estado:** `[ ]` Mejora de arquitectura (`P1`)
- **Contexto:** Mientras la app siga en Next.js BFF no conviene hacer un POC ni migrar a Drizzle (evita doble esquema/cliente y mantiene `pnpm check:db`), pero sí conviene evitar que los nuevos dominios (Permisología, Convenios, *Landed Cost*, *Watchtower*) llamen `prisma.*` directamente.
- **Propuesta:**
  - Definir puertos de repositorio en `@tariffos/agent` (`LegalKnowledgePort`, `TariffRepository`, `ComplianceRepository`, `BatchRepository`) con adaptadores Prisma 7 en `packages/database` o `apps/web/src/lib/agent/prisma-ports.ts`.
- **Beneficio:** Tests unitarios sin DB y portabilidad inmediata si al extraer `apps/api` se decide migrar a Drizzle para `pgvector` y SQL tipado.
- **Cuándo hacerlo:** Incrementalmente al construir cada nuevo módulo de comercio internacional.

---

### 4. Extraer `ProgressChannelPort` agnóstico (manteniendo Inngest v4 sin sobre-abstraer)
- **Estado:** `[ ]` Mejora de arquitectura (`P1` — ajustado por YAGNI)
- **Contexto:** `batch-executor.ts`, `persist-filing.ts` y `@tariffos/agent` ya son independientes de Inngest. Sin embargo, intentar abstraer Inngest detrás de un `JobQueuePort` genérico al mínimo común denominador de SQS/BullMQ haría perder la ejecución durable por pasos (`step.run`, throttling por tenant). Donde sí hay acoplamiento innecesario en UI es en los tokens propietarios de Inngest Realtime (`api/batch/[filingId]/token` + `use-batch-job.ts`).
- **Propuesta:**
  - Mantener `apps/web/src/lib/inngest/` explícitamente como capa de orquestación durable (no crear `JobQueuePort` ni `AuthPort` prematuramente).
  - Sí extraer **`ProgressChannelPort`**: centralizar el progreso vivo del batch en PostgreSQL + Supabase Realtime (o SSE estándar), quitando los tokens propietarios de Inngest Realtime del frontend.
- **Cuándo hacerlo:** Antes de sumar nuevos flujos largos de Auditoría Documental o *Landed Cost* en el Canvas.

---

### 5. Pipeline Multimodal (Fallback VLM) para PDFs Escaneados y Tablas Complejas
- **Estado:** `[ ]` Mejora evolutiva (`P1`)
- **Contexto:** `unpdf` funciona bien con PDFs digitales limpios, pero facturas comerciales escaneadas, fotos de guías o tablas con sellos superpuestos degradan la extracción antes de llegar al Tier 1 (*garbage-in, garbage-out*).
- **Propuesta:**
  - Mantener `unpdf` como Nivel 1 rápido/sin costo con heurística de densidad y encoding (`< 120` chars útiles o mojibake).
  - Agregar **Gate Matemático Determinista** (`verifyInvoiceMath` con `decimal.js`: `cantidad × precioUnitario ≈ totalLínea` y cuadre con `invoiceGrandTotal`) y **Fallback Visual VLM** (`StructuredExtractionPort` + ventanas de 5 páginas en Inngest) validado con Zod v4, más prorrateo determinista de flete/seguro (`allocateHeaderChargesByValue`) y bloqueo HITL si no cuadra.
  - **Especificación detallada:** ver [DOCUMENT_INGESTION_VLM_SPEC.md](./DOCUMENT_INGESTION_VLM_SPEC.md).
- **Cuándo hacerlo:** Al endurecer la ingesta de facturas/manifiestos reales de clientes.

---

### 6. Gate Estricto de Insuficiencia Merceológica (Zero Adivinación a 10 Dígitos)
- **Estado:** `[ ]` Mejora crítica de calidad (`P1`)
- **Contexto:** En aduanas reales llegan descripciones crípticas (ej. `"PART #4491-B ASSY"`) sin composición, función ni presentación. Ya existe `merceological-hitl.ts` en `@tariffos/agent`, pero debe garantizarse en producción que el flujo se detenga y pida ficha técnica vía HITL antes de adivinar una subpartida de 10 dígitos.
- **Propuesta:**
  - Evolucionar `merceological-hitl.ts` hacia un **Merceological Sufficiency Gate** de 3 filtros (`ProductMaster` lookup → Guardián Léxico determinista < 1 ms → Evaluador de bifurcación sobre `NationalTariff` que prohíbe caer en `"Los demás"` sin prueba positiva), bloqueando `safeLockedPrefix` y emitiendo preguntas cerradas de 1 clic / ficha técnica.
  - En lotes (`batch-executor.ts`), marcar solo los ítems ambiguos como `PENDING_MERCEOLOGY` sin pausar el resto del manifiesto, e incluir 15%–20% de casos trampa inclasificables en `pnpm eval:classify`.
  - **Especificación detallada:** ver [MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md](./MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md) · **Prompt de ejecución:** [P1_MERCEOLOGY_GATE_PROMPT.md](./P1_MERCEOLOGY_GATE_PROMPT.md).
- **Cuándo hacerlo:** Junto con las pruebas sobre facturas reales de agencias piloto.

---

## P2 — Observabilidad Avanzada y Gobernanza del Stack

### 7. Observabilidad Agéntica con OpenTelemetry (Langfuse / Arize Phoenix)
- **Estado:** `[ ]` Mejora evolutiva (`P2`)
- **Contexto:** `@tariffos/logger` cubre logs estructurados y `pnpm eval:classify` valida regresión offline, pero en producción falta tracing de spans para medir por modelo: tasa de acierto Fast-Path vs Tier 2, latencia `pgvector`, costo real por línea en batches y tasa de corrección humana en HITL.
- **Propuesta:**
  - Instrumentar `@tariffos/logger`, `@tariffos/agent` y `@tariffos/ai-client` con `@opentelemetry/api` (no-op en tests) usando convenciones `gen_ai.*` + `tariffos.*`, bootstrap `@vercel/otel` en `apps/web/src/instrumentation.ts` (`recordInputs: false` por privacidad) y propagación de `traceparent` en Inngest y `lastTraceparent` para cerrar el bucle HITL diferido (`match_6d` vs `match_exact`).
  - **Especificación detallada:** ver [OBSERVABILITY_OTEL_SPEC.md](./OBSERVABILITY_OTEL_SPEC.md).
- **Cuándo hacerlo:** Al operar múltiples proveedores/modelos en producción con volumen creciente.

---

### 8. Congelamiento de Versiones (Bleeding-Edge Stack) y Pruebas de Carga
- **Estado:** `[ ]` Regla operativa (`P2`)
- **Contexto:** El stack combina versiones muy recientes (Next.js 16, React 19, Tailwind v4, AI SDK v7, Prisma 7, Zod v4, `assistant-ui` + `eve`). Actualizar dependencias sin necesidad introduce fricción de mantenimiento; además, bajo concurrencia real (30+ agencias simultáneas) el cuello de botella estará en el pool de Supavisor (`6543`) y los timeouts de `/api/classify-stream`.
- **Propuesta:**
  - Congelar versiones principales de dependencias; solo actualizar cuando desbloquee valor directo para clientes o parches de seguridad.
  - Ejecutar pruebas de carga simulando múltiples agencias concurrentes sobre Supavisor (`6543`), Inngest y `/api/classify-stream` antes del escalado comercial.
  - Priorizar validación con facturas sucias reales sobre cualquier refactor arquitectónico especulativo (no migrar ORM ni extraer `apps/api` hasta tener demanda B2B real).
- **Cuándo hacerlo:** Política continua desde hoy; prueba de carga previa a onboarding masivo de agencias.

---

## Sugerencias Implementadas / Descartadas
*(Mover aquí los ítems cerrados con fecha y commit o motivo de descarte.)*
