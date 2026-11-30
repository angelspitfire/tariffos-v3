# Estrategia de Agentes, Desacoplamiento y Expansión de Producto (Comercio Internacional End-to-End)

Documento complementario a [STACK_AND_ARCHITECTURE.md](./STACK_AND_ARCHITECTURE.md) que recoge la visión de evolución de **TariffOS v3**: pasar de clasificación arancelaria y valoración base a una plataforma integral para todo el ciclo de **importación y exportación**, manteniendo bajo acoplamiento con proveedores externos.

---

## 1. Desacoplamiento Total del Flujo de la App

Actualmente, los proveedores de IA ya están aislados detrás de puertos (`LlmProviderPort` en `@tariffos/ai-client` y `DecisionProvider` en `@tariffos/agent`). Para que **ningún flujo de la aplicación** dependa directamente de un proveedor externo de infraestructura, el mismo patrón **Puerto + Adapter** aplica a las piezas restantes:

| Capacidad | Estado actual | Decisión recomendada |
| :--- | :--- | :--- |
| **LLM (Tier 2)** | `LlmProviderPort` + `getLlmProvider()` (`packages/ai-client`) | Ya desacoplado (~95%). Cambiar modelo/proveedor es configuración o 1 adapter. |
| **Decision Model (Tier 1)** | `DecisionProvider` (`packages/agent/src/lib/decision/provider.ts`) | Reemplazar selección fija (`prefersTypesafe()`) por un registro dinámico `{ [name]: adapter }`. |
| **Durable Execution (Inngest v4)** | `executeChunkedBatchPlan` puro + wrappers en `src/lib/inngest/` | **No abstraer detrás de `JobQueuePort` (YAGNI):** Inngest es ejecución durable por pasos (`step.run`, throttling por tenant), no una cola simple tipo SQS/BullMQ. Mantener lógica pura en `@tariffos/agent` y `src/lib/inngest/` como capa explícita de orquestación. |
| **Progreso en vivo** | Ligado a Inngest Realtime (`/api/batch/[filingId]/token`) | **Sí extraer `ProgressChannelPort`:** quitar tokens propietarios de Inngest Realtime del cliente y centralizar progreso en PostgreSQL + Supabase Realtime (o SSE estándar). |
| **Auth & Storage** | `@supabase/ssr` / Storage en rutas y helpers | Mantener pragmatismo en Auth (`YAGNI`); encapsular `StoragePort` (`createSignedUploadUrl`, `downloadObject`) si se requiere portabilidad S3/R2. |

---

## 2. Arquitectura de Agentes: 1 Copilot + Especialistas por Dominio

Para escalar a todo el ciclo de comercio internacional sin disparar costos, latencia ni pérdida de precisión, la arquitectura recomendada **no es un enjambre de agentes conversando entre sí**, sino:

1. **Orquestador de flujo en código determinista (`@tariffos/agent` + `Inngest v4`):**
   - Controla enrutamiento (`ProductMaster` → `Tier 1` → `Tier 2`), deduplicación, consultas a `pgvector`, ejecución de motores deterministas y compuertas HITL.
2. **1 Copilot Conversacional Principal (`assistant-ui` + `/api/classify-stream`):**
   - Cara única frente al usuario; interpreta intención y despacha tools/workflows según la etapa del ciclo (viabilidad, clasificación, permisología, cruce documental, exportación).
3. **Especialistas acotados por dominio (sin historial de chat):**
   - **Búsqueda de Legal Notes:** Paso previo **determinista** en código (`retrieveHybridCandidates` + `filterLegalNotesByChapter` sobre `pgvector`), no un agente aparte.
   - **Router de Clasificación (`ProductMaster` → `Tier 1` → `RGI 1→6`):** Reutiliza precedentes en `0 ms`, filtra por Decision Model y escala a 1 sola llamada estructurada RGI 1→6 cuando hace falta.
   - **Especialista 2 — Asesor de Valoración, Convenios y Exoneraciones (Post-Clasificación):** Se ejecuta *después* de fijar el código de 10 dígitos (bajo demanda, en modo Deep o ítems de alto valor) para evitar sesgo de conveniencia fiscal. Sugiere convenios (ALADI, MERCOSUR, ACE, TLCs), certificados de origen y decretos como propuestas HITL.
   - **Motor NTM Híbrido (Permisología):** El 80% sale **determinísticamente por SQL** desde `PermitType` / `HsPermitRequirement` y regímenes legales de `NationalTariff`; el especialista LLM solo entra para desambiguar notas condicionadas y excepciones.
   - **Auditor Documental Cruzado:** Reutiliza el pipeline VLM + Zod para cruzar Factura vs. Packing List vs. BL/AWB vs. Certificado de Origen antes del embarque.
4. **Motores Deterministas (TypeScript puro, cero LLM):**
   - `dutyEngine` (CIF/FOB, Incoterms, ad-valorem, IVA, antidumping), simulador de *Landed Cost* y validadores arancelarios. Los cálculos oficiales solo se recalculan en código cuando el broker aprueba una sugerencia.

### Mapa de Orquestación Multi-Dominio

```mermaid
flowchart LR
    U["Usuario (Importador / Exportador / Broker)"] --> COP["Copilot Principal\n(assistant-ui + Stream)"]

    COP -->|"1. Clasificar"| ROUTER["Router Clasificación\n(ProductMaster -> Tier 1 -> RGI 1-6)"]
    COP -->|"2. Optimizar / Valorar"| VAL["Especialista Valoración\n& Convenios / Exoneraciones"]
    COP -->|"3. Requisitos"| NTM["Motor NTM Híbrido\n(Tabla Regímenes + LLM Excepciones)"]
    COP -->|"4. Cruce Docs"| DOC["Auditor Documental\n(Factura vs PL vs BL vs Origen)"]

    ROUTER <--> PG["PostgreSQL + pgvector\n(Arancel, Leyes, ProductMaster)"]
    NTM <--> PG

    ROUTER --> DET["Motores Deterministas\n(dutyEngine, CIF, Incoterms)"]
    VAL -->|"Propuesta HITL\n(si aprueba broker)"| DET
    DET --> VIA["Simulador Landed Cost\n& Margen Export"]

    NTM --> CANVAS["Canvas / A2UI\n(Dossier, Viabilidad, Checklists)"]
    DOC --> CANVAS
    VIA --> CANVAS
```

---

## 3. Áreas de Producto Desbloqueadas por la Clasificación

En comercio internacional, el código arancelario (`HS` / `NCM` / `NANDINA`) actúa como la **llave primaria** que habilita todo el ciclo operativo:

1. **Estudio de Viabilidad y *Landed Cost* (Pre-Compra / Pre-Embarque):**
   - Simulación completa de costo puesto en destino (*FOB/CIF + flete + seguro + arancel + IVA + tasas portuarias + agenciamiento + margen*).
   - Comparador de orígenes (*Sourcing*): evaluar si conviene importar desde un país con acuerdo preferencial frente a otro con arancel pleno.
2. **Permisología y Barreras No Arancelarias (Compliance):**
   - Checklist automático de requisitos previos al embarque por código de 10 dígitos (permisos sanitarios, fitosanitarios, reglamentos técnicos, licencias previas, cupos o prohibiciones) para evitar retenciones y *demurrage*.
3. **Reglas de Origen y Expansión para Exportadores:**
   - Validación de **reglas de origen** (salto arancelario o % de contenido regional) para emitir Certificados de Origen y acceder a arancel 0% en mercados destino.
   - Identificación de países con mejor trato arancelario para un producto exportable.
4. **Auditoría Documental Cruzada (Pre-Despacho):**
   - Cruce automático entre **Factura Comercial + Packing List + BL/AWB + Certificado de Origen** antes del embarque para detectar inconsistencias en pesos, descripciones, Incoterms, valores o códigos.
5. **Auditoría Histórica y Recuperación / Defensa Aduanera:**
   - Revisión de declaraciones pasadas (DUA/DAM) frente al arancel vigente y precedentes para detectar riesgos de multa o pagos en exceso recuperables.
6. **Maestro de Productos (SKU → Arancel) y Pre-Llenado Aduanero:**
   - Consolidar un catálogo validado por cliente (evolución de `precedents`) para pre-llenar borradores de declaraciones aduaneras (DUA/DAM) o integrarse con ERPs y software de agencias aduanales.
7. **Monitor Regulatorio Continuo (*Watchtower*):**
   - Aprovechar los pipelines de ingesta legal y jobs periódicos para alertar automáticamente a cada cliente cuando un decreto, gaceta, exoneración o medida antidumping afecte sus SKUs recurrentes.

---

## 4. Hoja de Ruta Priorizada por Tracción Comercial

Cada nueva capacidad sigue el mismo contrato modular (**puerto/módulo en `@tariffos/agent` + tool en el Copilot + superficie A2UI en el Canvas**):

| Orden | Módulo | Justificación comercial y técnica |
| :--- | :--- | :--- |
| **1 (En curso)** | Clasificación RGI + Maestro SKU (`ProductMaster`) + Lotes | Resuelve el dolor diario de la agencia aduanal y alimenta la memoria institucional. |
| **2 (Inmediato)** | Permisología Híbrida (SQL + LLM Excepciones) + Convenios / Exoneraciones | Completa el expediente aduanero real reutilizando `PermitType` / `HsPermitRequirement` y `pgvector`. |
| **3 (Alto ticket)** | Auditoría Documental Cruzada (Factura vs. PL vs. BL/AWB vs. Origen) | Reutiliza el pipeline VLM + Zod; evita multas operativas y *demurrage* antes de transmitir a aduana. |
| **4 (Retención)** | *Watchtower* Regulatorio | Bajo esfuerzo sobre `ProductMaster` + ingesta de gacetas; altísimo efecto anti-churn. |
| **5 (Nuevo Buyer)** | Simulador *Landed Cost* + Reglas de Origen Export | Capta importadores/exportadores directos y *freight forwarders* modelando gastos logísticos locales. |
