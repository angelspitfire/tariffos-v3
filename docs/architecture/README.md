# Arquitectura y Especificaciones Técnicas — TariffOS v3

Índice de los documentos de arquitectura, estrategia agéntica y especificaciones técnicas de evolución en `docs/architecture/`.

## Visión General y Estrategia
- **[STACK_AND_ARCHITECTURE.md](./STACK_AND_ARCHITECTURE.md)** — Resumen del stack tecnológico, diagrama de componentes (`4` capas), flujos End-to-End (tiempo real y micro-batching Inngest) y gates vigentes (`pnpm eval:classify`, `pnpm check:db`).
- **[PRODUCT_EXPANSION_AND_AGENT_STRATEGY.md](./PRODUCT_EXPANSION_AND_AGENT_STRATEGY.md)** — Estrategia de desacoplamiento total del flujo, patrón *1 Copilot + Especialistas por Dominio*, y hoja de ruta hacia comercio internacional end-to-end (importación y exportación).
- **[ARCHITECTURE_SUGGESTIONS.md](./ARCHITECTURE_SUGGESTIONS.md)** — Archivo vivo de riesgos verificados (`P0`), mejoras de desacoplamiento (`P1`) y observabilidad/gobernanza (`P2`).

## Especificaciones Técnicas (`P0` / `P1` / `P2`)
- **[RLS_TENANT_ISOLATION_SPEC.md](./RLS_TENANT_ISOLATION_SPEC.md)** (`P0 #1`) — Aislamiento multi-tenant en 2 capas (`db.forTenant(tenantId)` con `Prisma.$extends` + rol `tariffos_app` `NOBYPASSRLS` + Supavisor `:6543` + `$tenantQueryRaw`).
- **[DUTY_ENGINE_V2_SPEC.md](./DUTY_ENGINE_V2_SPEC.md)** (`P0 #2`) — *Rule-Driven Tax Pipeline* agnóstico por jurisdicción con `decimal.js`, `DecimalString`, `calculationDate`, `FiscalContextResolverPort` y `calculationSnapshot`.
- **[DOCUMENT_INGESTION_VLM_SPEC.md](./DOCUMENT_INGESTION_VLM_SPEC.md)** (`P1 #5`) — Pipeline híbrido de ingesta (`unpdf` + heurística → Text LLM + Zod v4 → Gate Matemático Determinista → Fallback VLM en ventanas de 5 páginas) + prorrateo determinista y bloqueo HITL.
- **[MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md](./MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md)** (`P1 #6`) — Gate de suficiencia merceológica en 3 filtros (`ProductMaster` → Guardián Léxico → Evaluador de bifurcación en `NationalTariff`) + `PENDING_MERCEOLOGY`.
- **[EVAL_UNCLASSIFIABLE_TRAPS_SPEC.md](./EVAL_UNCLASSIFIABLE_TRAPS_SPEC.md)** (`P1 #6` Evals) — Batería de 15 casos trampa OMA (`TRAP-01`..`TRAP-15`), `scoreTrapCase` y meta de *Abstention Precision* $\ge 93\%$ en `pnpm eval:classify`.
- **[P1_MERCEOLOGY_GATE_PROMPT.md](./P1_MERCEOLOGY_GATE_PROMPT.md)** — Prompt listo para ejecutar la implementación de `P1 #6` y `--suite=traps`.
- **[OBSERVABILITY_OTEL_SPEC.md](./OBSERVABILITY_OTEL_SPEC.md)** (`P2 #7`) — Instrumentación agnóstica con `@opentelemetry/api` (`gen_ai.*` + `tariffos.*`), propagación de `traceparent` en Inngest, cierre diferido de HITL y `@vercel/otel`.
- **[ADR_DEEP_MODULES_AND_V2_CONSOLIDATION.md](./ADR_DEEP_MODULES_AND_V2_CONSOLIDATION.md)** (`Consolidación v3`) — ADR de módulos profundos sobre `HEAD 34ee2c9`: secuencia aprobada (`Fase 0` codec preservador de planes → `#1` `executeAuthorizedClassification` en `@tariffos/agent` + ensamblador `@tariffos/runtime` y corte `agent/ → apps/web` → `#5` blindaje `db.forTenant` con `GLOBAL` y bulk upsert en 1 tx → `#2` cableado de motores v2 + puente UI `pending_merceology` → `#3 + #4` sesión/Canvas con overlay inmutable sin `Workspace*Slot`) y criterios de verificación sin mocks.
- **[ADR_PHASE2_GRAPHRAG_SPEC.md](./ADR_PHASE2_GRAPHRAG_SPEC.md)** (`Fase 2`) — ADR oficial de GraphRAG Híbrido de 2 capas sobre Prisma `multiSchema` (`public` + `graph`) + `pgvector`, `LegalCrossReference`, salto 1-hop filtrado a `calculationDate`, gate estricto de Tier 0 y doble blindaje multi-tenant.
