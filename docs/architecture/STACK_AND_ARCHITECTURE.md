# Stack y Arquitectura de TariffOS v3

Resumen del stack tecnológico actual de **TariffOS v3** (verificado en [package.json](../../package.json), [apps/web/package.json](../../apps/web/package.json) y `packages/*`) y diagrama de conexión entre sus componentes.

---

## 1. Resumen del Stack

| Capa | Tecnología | Propósito en el proyecto |
| :--- | :--- | :--- |
| **Monorepo & Tooling** | `pnpm` (v12) · `TypeScript` · `oxlint` · `Vitest` · `Playwright` | Workspaces (`apps/web`, `packages/*`), gate de verificación (`pnpm check`), auditoría de esquema/RLS (`pnpm check:db`), evals de clasificación (`pnpm eval:classify`) y pruebas unitarias/E2E. |
| **Frontend & UI** | **Next.js 16** (`16.4.6`) · **React 19** · **Tailwind CSS v4** · **Radix UI** · **Framer Motion** · **Recharts** | App Router, diseño atómico (`atoms/`, `molecules/`, `organisms/`, `templates/`), landing/onboarding, workspace y Canvas contextual. |
| **Chat & UI Agéntica** | **assistant-ui** (`@assistant-ui/react` 0.15, `ai-sdk`, `eve`, `generative-ui`) · **Vercel AI SDK v7** (`ai`, `@ai-sdk/react`) | Thread, Composer, ThreadList, Tool UIs inline, tarjetas HITL (aprobación humana) y generación de superficies dinámicas (A2UI) acopladas al Canvas derecho. |
| **Orquestación & Async** | **Eve** (`1.4.0`) · **Inngest v4** (`4.27.0`) · **Vercel** | Streaming de clasificación/chat (`/api/classify-stream`), ejecución durable de lotes masivos de facturas (`/api/inngest`) con concurrencia/throttling por tenant. |
| **Motor de Decisión (`@tariffos/agent`)** | **Proveedor de IA flexible** (puertos hexagonales): **Decision Model** (ej. Jev, Gemini Decision 1, Microsoft-Decision-1, Kev, Jev-Style, Clef, etc.) · **@tariffos/ai-client** → **LLM** (Gemini, Nemotron, Llama, DeepSeek, Qwen, etc.) · **unpdf** · **Zod v4** | Arquitectura hexagonal con proveedor intercambiable: Pre-Gate / Fast-Path (Decision Model), razonamiento RGI 1→6 (LLM), extracción de facturas PDF, búsqueda web y cálculo arancelario/CIF determinista en TypeScript puro. |
| **Datos, Auth & Storage** | **Supabase** (`@supabase/ssr`, `@supabase/supabase-js`) · **Prisma 7** (`@prisma/adapter-pg`, `pg`) · **PostgreSQL + `pgvector`** | Auth/sesiones, Storage de adjuntos, Realtime, tablas multi-tenant con RLS, catálogo arancelario (`NationalTariff`), memoria por tenant (`ProductMaster`) y recuperación vectorial (`LegalKnowledgeChunk`). |
| **Paquetes internos** | `@tariffos/agent` · `@tariffos/ai-client` · `@tariffos/database` · `@tariffos/shared-types` · `@tariffos/env` · `@tariffos/logger` | Separación de dominio agéntico, adaptador LLM, acceso/migraciones DB, tipos compartidos, validación de entorno y logging. |

---

## 2. Diagrama de Conexión de la App

```mermaid
flowchart LR
    subgraph Client["1. Cliente (Next.js 16 / React 19)"]
        direction TB
        UI["UI & Funnel\n(Tailwind v4 + Radix)"]
        AUI["Chat Agéntico\n(assistant-ui + AI SDK)"]
        CANVAS["Right Canvas / A2UI\n(Dossier, Batch, Charts)"]
    end

    subgraph WebAPI["2. BFF / APIs (apps/web)"]
        direction TB
        STREAM["/api/classify-stream\n(Streaming + Eve)"]
        REST["APIs REST (/api/*)\n(workspace, batch, billing,\nadmin, bcv)"]
        INNGEST_EP["/api/inngest\n(Webhook Inngest v4)"]
    end

    subgraph Core["3. Motor & Async"]
        direction TB
        SYS1["Tier 1: Decision Model\n(Proveedor flexible:\nJev, Gemini Decision 1,\nMicrosoft-Decision-1, Kev, Clef)"]
        SYS2["Tier 2: LLM RGI 1-6\n(@tariffos/ai-client flexible:\nGemini, Nemotron, Llama,\nDeepSeek, Qwen)"]
        DET["Motor Determinista\n(dutyEngine, CIF, Incoterms)"]
        INNGEST["Inngest v4\n(Colas Batch y Retries)"]
    end

    subgraph Data["4. Datos & Auth"]
        direction TB
        PG["PostgreSQL + pgvector\n(Prisma 7 · Tariffs, RAG,\nDossiers + RLS)"]
        SB["Supabase\n(Auth JWT, Storage, Realtime)"]
    end

    %% Flujo principal de izquierda a derecha
    AUI <-->|"A2UI"| CANVAS
    AUI <-->|"Stream"| STREAM
    UI --> REST
    UI <-->|"Auth / Realtime"| SB

    STREAM --> SYS1
    REST --> PG
    REST --> SB
    REST -->|"Encola lotes"| INNGEST
    INNGEST <-->|"Steps"| INNGEST_EP
    INNGEST_EP --> SYS1

    SYS1 -->|"Fast-Path"| DET
    SYS1 -->|"Si es ambiguo"| SYS2
    SYS2 --> DET
    SYS1 <-->|"RAG + Tariffs"| PG
    SYS2 <-->|"RAG + Tariffs"| PG
```

---

## 3. Flujo de Conexión End-to-End

### 3.1. Flujo en Tiempo Real (Chat Agéntico + Canvas + Clasificación Híbrida)

```mermaid
sequenceDiagram
    actor U as Usuario
    participant UI as assistant-ui + Canvas (apps/web)
    participant API as /api/classify-stream (AI SDK + Eve)
    participant SYS1 as Tier 1: Decision Model (Flexible)
    participant SYS2 as Tier 2: LLM RGI 1-6 (Flexible)
    participant DET as Motor Determinista (dutyEngine)
    participant DB as PostgreSQL + pgvector (Prisma 7)

    U->>UI: Envía consulta o ítem
    UI->>API: POST stream (cookie sesión Supabase)
    API->>SYS1: Evalúa Pre-Gate / Fast-Path
    SYS1->>DB: Consulta catálogo (NationalTariff)

    alt Caso resuelto en Fast-Path
        SYS1-->>DET: Código arancelario preliminar
    else Ítem ambiguo o complejo
        SYS1->>SYS2: Escala a razonamiento RGI 1->6
        SYS2->>DB: Búsqueda híbrida pgvector (LegalKnowledgeChunk)
        DB-->>SYS2: Notas legales y precedentes
        SYS2-->>DET: Clasificación RGI validada
    end

    DET-->>API: Arancel, CIF e impuestos calculados
    API-->>UI: Stream de tokens + Tool UIs / HITL / A2UI
    UI-->>U: Respuesta en Thread + actualización en Canvas
```

### 3.2. Flujo Asíncrono por Lotes (Batch Facturas / Manifiestos)

```mermaid
sequenceDiagram
    actor U as Usuario
    participant UI as Workspace UI (apps/web)
    participant API as /api/batch y /api/attachments
    participant SB as Supabase Storage + Auth
    participant INN as Inngest v4 (/api/inngest)
    participant AGT as @tariffos/agent (Tier 1 -> Tier 2 -> Det.)
    participant DB as PostgreSQL (Prisma 7 + Realtime)

    U->>UI: Sube factura / manifiesto masivo
    UI->>SB: Sube archivo a Storage
    UI->>API: Inicia lote (/api/batch)
    API->>DB: Crea BatchJob (tenant + RLS)
    API->>INN: Encola evento de procesamiento
    API-->>UI: Responde batchId inmediatamente

    loop Por cada micro-batch deduplicado (concurrency/throttle por tenant)
        INN->>AGT: Ejecuta step durable (executeChunkedBatchPlan)
        AGT->>DB: Precedentes / RAG pgvector + onChunkDone
    end

    DB-->>UI: Notificación vía Supabase Realtime / Polling
    UI-->>U: Actualiza BatchManifestView en Canvas
```

1. **Interacción en tiempo real (Chat + Canvas):**
   El usuario interactúa desde `assistant-ui` en `apps/web`, que se conecta por streaming con `/api/classify-stream` (Vercel AI SDK + Eve). Según el resultado del agente, el chat renderiza **Tool UIs inline / tarjetas HITL** (aprobación) y sincroniza la vista detallada en el **Canvas derecho** (A2UI).
2. **Clasificación híbrida con memoria previa y proveedor flexible (`@tariffos/agent`):**
   - **Memoria por tenant (`ProductMaster` / `precedents`):** Antes de escalar a inferencia pesada, el flujo consulta precedentes y catálogo maestro del tenant para reutilizar clasificaciones ya validadas.
   - **Proveedor intercambiable:** Tanto el modelo de decisión como el LLM están desacoplados detrás de puertos y `@tariffos/ai-client`, por lo que el proveedor puede cambiarse sin tocar la lógica de negocio.
   - **Tier 1 (Decision Model):** Un modelo de decisión (Jev, Gemini Decision 1, Microsoft-Decision-1, Kev, Jev-Style, Clef, etc.) evalúa pre-gates y rutas rápidas.
   - **Tier 2 (LLM):** Si el ítem es ambiguo o complejo, `@tariffos/ai-client` enruta hacia el LLM configurado (Gemini, Nemotron, Llama, DeepSeek, Qwen, etc.) para ejecutar razonamiento estricto **RGI 1→6** apoyado en búsqueda híbrida (`pgvector` sobre `LegalKnowledgeChunk` y `NationalTariff`).
   - **Cálculo determinista (`dutyEngine`):** Los aranceles, valoración CIF e impuestos se calculan siempre en TypeScript puro (nunca por el LLM).
3. **Procesamiento por lotes (Micro-batching + Deduplicación):**
   Cuando se suben facturas masivas o manifiestos (`/api/batch`, `/api/attachments`), los archivos van a **Supabase Storage** y las tareas se despachan a **Inngest v4** (`/api/inngest`). En `batch-executor.ts` (`executeChunkedBatchPlan`), los ítems se **deduplican** y se clasifican por representativos en **micro-batches** (`DEFAULT_MICRO_BATCH_SIZE`) con control de concurrencia por tenant, reintentos y callbacks `onChunkDone` hacia PostgreSQL/Realtime.
4. **Persistencia, seguridad y gates:**
   **Supabase** gestiona Auth, Storage y Realtime (con RLS habilitado en `44/44` tablas verificado por `pnpm check:db`); **Prisma 7** (`@tariffos/database` con `@prisma/adapter-pg`) centraliza el acceso tipado a PostgreSQL y `pgvector` (actualmente mediante predicados explícitos `tenantId` en aplicación). La calidad del clasificador y de la DB se valida con `pnpm eval:classify` y `pnpm check:db`.
