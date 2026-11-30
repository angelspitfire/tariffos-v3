# Especificación Técnica: Gate de Suficiencia Merceológica (`Merceological Sufficiency Gate`)

- **Estado:** Propuesta técnica (`P1 #6` en [ARCHITECTURE_SUGGESTIONS.md](./ARCHITECTURE_SUGGESTIONS.md)) · **Prompt de ejecución:** [P1_MERCEOLOGY_GATE_PROMPT.md](./P1_MERCEOLOGY_GATE_PROMPT.md)
- **Alcance:** `packages/agent/src/lib/pipeline/merceological-hitl.ts`, `apps/web/src/lib/inngest/batch-executor.ts`, `assistant-ui` / `BatchManifestView`, `pnpm eval:classify`

---

## 1. Objetivo

Reemplazar umbrales arbitrarios de `confidenceScore` del LLM por una **condición estructural del árbol arancelario**: una descripción es suficiente sí y solo sí contiene los atributos discriminantes necesarios para colapsar a una única hoja en la nomenclatura nacional (`NCM`, `HTSUS`, `TARIC`, `TIGIE`) sin inventar supuestos ni abusar de subpartidas residuales (`"Los demás"` / `"Other"`).

---

## 2. Arquitectura de 3 Filtros Secuenciales (Antes de RGI Tier 2)

1. **Filtro 0 — Lookup en `ProductMaster` (Bypass por memoria institucional):**
   - Si `skuOrPartNumber + supplierName` ya existe validado en `ProductMaster` del tenant con sus atributos merceológicos, se resuelve en **0 ms** sin interrumpir al operador.
2. **Filtro 1 — Guardián Léxico Determinista (`lexical-merceology-guard.ts`, < 1 ms, \$0):**
   - Bloquea antes de gastar tokens de IA:
     - Códigos alfanuméricos puros sin sustantivo descriptivo (`isPurePartNumberOrCode`: ej. `"PN 4491-B20 12X40MM"` → `OPAQUE_PART_NUMBER_ONLY`).
     - Términos genéricos prohibidos por aduana si vienen solos (`"spare parts"`, `"accessories"`, `"samples"`, `"repuestos"`, `"varios"` → `PROHIBITED_GENERIC_TERM`).
3. **Filtro 2 — Colapso de Sub-árbol Arancelario (`branch-split-gate.ts`):**
   - Recupera las hojas candidatas (`TariffSiblingNode[]`) en `NationalTariff`.
   - Evalúa estrictamente sobre el texto provisto (prohibido asumir valores por defecto y prohibido caer en `"Los demás"` sin prueba positiva de exclusión) si las ramas hermanas divergen en un eje no declarado (`IDENTITY_WHAT_IS_IT`, `MATERIAL_COMPOSITION`, `PRINCIPAL_FUNCTION`, `SPECIFIC_VS_GENERAL_PART`, `DEGREE_OF_PROCESSING`, `PRESENTATION_OR_PACKAGING`, `TECHNICAL_THRESHOLD`).
   - Si falta información, bloquea el prefijo seguro más largo (`safeLockedPrefix`, ej. `"8481.30"`) y genera **1 a 3 preguntas cerradas** (`DiscriminatingQuestionSchema`) cuyas opciones mapean directo a `narrowsToPrefixes`.

---

## 3. Contratos de Dominio (`merceology-gate.schema.ts`)

- `MerceologicalAxisSchema`: los 7 ejes universales de la OMA (100% agnósticos de país).
- `DiscriminatingQuestionSchema`: `{ id, axis, question, options: [{ label, narrowsToPrefixes }], allowCustomTextOrDatasheet }`.
- `SufficiencyVerdictSchema`: unión discriminada:
  - `SUFFICIENT`: `{ status: 'SUFFICIENT', normalizedMerceology }`
  - `NEEDS_MERCEOLOGY_HITL`: `{ status: 'NEEDS_MERCEOLOGY_HITL', safeLockedPrefix, blockingReason, candidateBranchesCount, missingAxes, questions, requestDatasheetUpload }`

---

## 4. Integración en Chat y en Batch (Inngest v4)

### A. Tiempo Real (`/api/classify-stream` + `assistant-ui` + Canvas)
- Detiene Tier 2 y `dutyEngine`, emite tool call `requestMerceologyClarification(verdict)` renderizando una tarjeta HITL con botones de selección rápida (`options`) y dropzone para ficha técnica.
- Al confirmar el usuario, completa la clasificación, ejecuta `dutyEngine` y persiste automáticamente `SKU + Proveedor → Atributos Merceológicos` en `ProductMaster`.

### B. Lote Masivo (`batch-executor.ts` en Inngest v4)
- **No pausa el lote completo:** los ítems suficientes continúan hasta `CLASSIFIED` + cálculo determinista; los ambiguos quedan en `PENDING_MERCEOLOGY` con su `safeLockedPrefix` y `questions`.
- En `BatchManifestView` (Canvas derecho), el operador filtra `"Requieren Ficha / Aclaratoria"`, responde o adjunta catálogo y re-dispara únicamente esos ítems.

---

## 5. Regla para `pnpm eval:classify`

Incluir **15%–20% de "Casos Trampa Inclasificables"** (batería de 15 casos OMA y evaluador `scoreTrapCase` con meta de **Abstention Precision $\ge 93\%$**): ver especificación completa en [EVAL_UNCLASSIFIABLE_TRAPS_SPEC.md](./EVAL_UNCLASSIFIABLE_TRAPS_SPEC.md).
