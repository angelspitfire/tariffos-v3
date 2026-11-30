# Especificación Técnica: Observabilidad Agéntica con OpenTelemetry (`@opentelemetry/api`)

- **Estado:** Propuesta técnica (`P2 #7` en [ARCHITECTURE_SUGGESTIONS.md](./ARCHITECTURE_SUGGESTIONS.md))
- **Alcance:** `packages/logger`, `packages/agent`, `packages/ai-client`, `apps/web/src/instrumentation.ts`, `apps/web/src/lib/inngest/batch-executor.ts`, endpoint HITL

---

## 1. Objetivo

Instrumentar el pipeline completo sin acoplar `@tariffos/agent` ni `@tariffos/ai-client` a un proveedor comercial (Langfuse, Arize Phoenix, Datadog, Grafana Tempo o Honeycomb), usando **`@opentelemetry/api`** + convenciones semánticas `gen_ai.*` + atributos de dominio `tariffos.*`, y resolviendo la **asincronía de las tarjetas HITL** mediante persistencia de `traceparent`.

---

## 2. Taxonomía de Atributos (`telemetry-conventions.ts`)

Colocar en `@tariffos/logger` (o `@tariffos/shared-types`) para mantener estabilidad de dashboards aunque cambien los modelos:

- **Contexto:** `tariffos.tenant.id`, `tariffos.jurisdiction.code`, `tariffos.channel` (`REALTIME_STREAM` | `INNGEST_BATCH`), `tariffos.dossier.id`, `tariffos.batch.id`.
- **Ingesta Documental:** `tariffos.ingestion.path` (`FAST_TEXT_UNPDF` | `VISUAL_VLM_FALLBACK`), `tariffos.ingestion.fallback_reason`, `tariffos.ingestion.math_reconciled`, `tariffos.ingestion.page_count`.
- **Memoria + Gate Merceológico:** `tariffos.memory.hit`, `tariffos.merceology.status`, `tariffos.merceology.blocking_reason`, `tariffos.merceology.locked_prefix_digits`.
- **Enrutamiento + GenAI OTel:** `tariffos.routing.resolved_by` (`MEMORY` | `TIER1_DECISION` | `TIER2_LLM_RGI` | `HALTED_MERCEOLOGY_GATE`), `gen_ai.system`, `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `tariffos.ai.cost_usd`.
- **RAG (`pgvector`):** `tariffos.rag.top_similarity`, `tariffos.rag.chunks_retrieved`.
- **Resultado HITL (Ground Truth):** `tariffos.hitl.action` (`APPROVED_AS_IS` | `OVERRIDDEN_CODE` | `MERCEOLOGY_PROVIDED`), `tariffos.hitl.ai_code`, `tariffos.hitl.human_code`, `tariffos.hitl.match_6d`, `tariffos.hitl.match_exact`.

---

## 3. Helpers de Instrumentación y Propagación (`packages/logger/src/tracing.ts`)

- **`withAgentSpan(spanName, attrs, fn)`:** Crea spans vía `@opentelemetry/api` (no-op de costo cero en tests sin exportador), captura errores/status y retorna `TraceCorrelation` (`traceparent`, `traceId`, `spanId`).
- **`withRestoredTraceparent(traceparent, fn)`:** Rehidrata el contexto padre cuando:
  1. **Inngest v4** ejecuta steps asíncronos en otra invocación serverless (pasando `traceparent` en el payload del evento).
  2. **Resolución HITL diferida:** se persiste `lastTraceparent` en la línea del expediente (`FilingLine` / `DecisionArtifact`); cuando el agente aduanal aprueba o corrige minutos/días después, el endpoint HITL emite un span `tariffos.hitl.verdict` enlazado al `traceparent` original.

---

## 4. Bootstrap en Next.js 16 y AI SDK v7

- **`apps/web/src/instrumentation.ts`:** `registerOTel({ serviceName: 'tariffos-web' })` vía `@vercel/otel`, exportando por OTLP HTTP estándar mediante `OTEL_EXPORTER_OTLP_ENDPOINT` y `OTEL_EXPORTER_OTLP_HEADERS`.
- **Privacidad en `@tariffos/ai-client`:** Activar `experimental_telemetry: { isEnabled: true, recordInputs: false, recordOutputs: true, functionId: 'tariffos.rgi_stream' }` (`recordInputs: false` evita fugar precios FOB o PII si el colector no es self-hosted).

---

## 5. Indicadores Clave en Producción

1. **Economía del Embudo (Tier Deflection Rate):** `%` resuelto en `MEMORY` vs `TIER1_DECISION` vs `TIER2_LLM_RGI`.
2. **`match_6d` vs `match_exact`:** Si acierta 6 dígitos (`96%`) pero cae en apertura nacional (`72%`), el problema está en el chunking de notas nacionales en `pgvector`, no en el razonamiento RGI.
3. **Salud Documental (`VISUAL_VLM_FALLBACK %`):** Impacto de PDFs escaneados/rotos por cliente.
4. **Calibración del Gate Merceológico:** Balance entre `NEEDS_MERCEOLOGY_HITL` y `OVERRIDDEN_CODE`.
5. **Auto-alimentación de `pnpm eval:classify`:** Todo `OVERRIDDEN_CODE` alimenta el Golden Dataset de regresión.
