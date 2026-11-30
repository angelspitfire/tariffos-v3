# Especificación Técnica: Pipeline Híbrido de Ingesta Documental (`unpdf` + Gate Matemático + Fallback VLM)

- **Estado:** Propuesta técnica (`P1 #5` en [ARCHITECTURE_SUGGESTIONS.md](./ARCHITECTURE_SUGGESTIONS.md))
- **Alcance:** `packages/agent/src/adapters/invoice-llm-extractor.ts`, `packages/ai-client`, `apps/web/src/lib/inngest/batch-executor.ts`, `assistant-ui` / Canvas HITL

---

## 1. Objetivo

Evitar que `unpdf` destruya alineaciones de columnas o pase datos corruptos (*garbage-in, garbage-out*) en facturas escaneadas, fotos de guías, tablas multilínea o sellos superpuestos. El pipeline combina **extracción rápida gratuita**, **reconciliación aritmética determinista (`decimal.js`)** y **fallback multimodal (VLM)** antes de enviar cualquier ítem al clasificador RGI o a `dutyEngine`.

---

## 2. Flujo de Decisión (`DocumentIngestionPipeline`)

1. **Etapa 1 — Heurística sobre `unpdf` (< 80 ms, costo \$0):**
   - Extrae texto por página y evalúa densidad de caracteres útiles y ratio de mojibake (`\uFFFD`).
   - Si alguna página tiene `< 120` caracteres útiles o fuentes corruptas → salta directo a **Etapa 2B (VLM)**.
2. **Etapa 2A — Estructuración rápida por Texto (Text LLM + Zod v4):**
   - Convierte el texto limpio al esquema canónico `ExtractedCommercialInvoice`.
3. **Etapa 3 — Gate Matemático Determinista (`verifyInvoiceMath` con `decimal.js`):**
   - Verifica por línea: $\text{cantidad} \times \text{precioUnitario} \approx \text{totalLínea}$ (tolerancia $\le 0.05$).
   - Verifica a nivel documento: suma de líneas + flete + seguro − descuentos $\approx \text{invoiceGrandTotal}$ (tolerancia $\le 0.10$, contemplando totales con cargos incluidos o solo mercancía).
   - Si falla cualquiera de los invariantes (o hay `needsHumanReview === true`), descarta la extracción de texto y escala a **Etapa 2B (VLM)**.
4. **Etapa 2B — Extracción Multimodal (VLM vía `@tariffos/ai-client` + Zod v4):**
   - Envía PDF nativo (`application/pdf` si el proveedor lo soporta, ej. Gemini) o páginas renderizadas a 150–200 DPI en ventanas de 5 páginas (`PdfPageRendererPort` para modelos visión como Qwen-VL / Nemotron-VL).

---

## 3. Contratos y Puertos Hexagonales

- **Esquema Zod v4 (`invoice-extraction.schema.ts`):**
  - `ExtractedCommercialInvoiceSchema` (`documentType`, `currencyCode`, `incoterm`, `totals`, `lines[]`) con `DecimalStr` (sin `number` IEEE 754).
  - `ExtractedInvoiceLineSchema` separa datos contables (`quantity`, `unitCode`, `netWeightKg`, `unitPrice`, `lineTotal`) de pistas merceológicas (`technicalHints`: `materialComposition`, `intendedUse`, `brandAndModel`), `originCountryIso2`, `supplierSuggestedHsCode` (no confiable, auditado en Tier 1) y `needsHumanReview` / `reviewReason`.
- **Puertos (`ports/structured-extraction.port.ts`):**
  - `StructuredExtractionPort`: `extractFromText(...)` y `extractFromVisualDocument(...)`.
  - `PdfPageRendererPort`: `renderPagesToImages(pdfBytes, pageNumbers)` solo cuando el VLM no acepta PDF nativo.

---

## 4. Prorrateo Determinista de Cargos (`allocateHeaderChargesByValue`)

El flete internacional y seguro suelen venir al pie de la factura, no por línea. Nunca delegar el prorrateo al LLM/VLM:

- Calcular el prorrateo por valor FOB (o peso bruto según jurisdicción) con `decimal.js`.
- Ajustar el centavo residual en la línea de mayor valor para que la suma prorrateada sea idéntica al centavo al total de la factura antes de alimentar `CommercialItemValuationInput` en `dutyEngine`.

---

## 5. Reglas de Producción para Inngest v4 y HITL

1. **Facturas multipágina (+15 páginas) en Inngest:**
   - Partir el PDF en ventanas de **5 páginas por `step.run`** en `batch-executor.ts` para evitar degradación de atención ("lost in the middle") y truncamiento de `maxOutputTokens`, ejecutando `verifyInvoiceMath` sobre el consolidado final.
2. **Bloqueo HITL en `assistant-ui` / Canvas:**
   - Si tras el VLM `mathReconciled === false` o alguna fila tiene `needsHumanReview === true`, bloquear la liquidación automática y disparar tarjeta HITL señalando `pageNumber` y `lineNumber` exactos para corrección en el Canvas derecho antes de correr `dutyEngine`.
