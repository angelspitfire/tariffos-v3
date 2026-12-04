---
description: Use when the user pastes or attaches a multi-item commercial invoice, packing list, or manifest (2 to 25 items) to classify in chat with live streaming triage.
---

# Análisis de Manifiestos y Facturas en Chat (2 a 25 líneas)

Usa este procedimiento cuando el usuario pegue una lista de mercancías, tabla de factura comercial, packing list o adjunte un documento con múltiples ítems dentro del hilo.

## 1. Conteo y ruteo por volumen
- **1 solo ítem:** no uses esta skill; carga `ve-rgi-classification` y ejecuta `classify_item`.
- **2 a 25 ítems:** extrae cada línea con sus campos limpios (`sku`, `description`, `originCountry`, `quantityText`, `unitPrice`, `fobValue`, `cifValue`) y la metadata documental (`documentReference`, `documentDate`, `shipper`, `consignee`, `countryOfOrigin`, `routeOrIncoterm`, `totalDeclaredValue`, `currencyCode`) y llama directamente a **`analyze_invoice_manifest`**. Esto transmite progreso en vivo y abre el tab **Lote** del Canvas sin obligar al usuario a subir un archivo aparte ni esperar polling.
- **Más de 25 ítems o PDF escaneado (`storageKey`):** invoca directamente **`enqueue_invoice_batch`** pasando el `storageKey` exacto del encabezado del adjunto (sin inventar rutas), `fileName` y `estimatedItems`, para procesarlo en segundo plano en este mismo hilo.

## 2. Normalización de líneas antes de llamar a `analyze_invoice_manifest`
- Conserva códigos SKU/parte y descripciones técnicas completas (material, potencia, capacidad, uso) por línea.
- Si el origen no aparece por línea, usa el país de procedencia de la cabecera o `'CN'` como respaldo, indicándolo al usuario.
- Si los montos vienen en valor unitario × cantidad, calcula el subtotal por línea para `fobValue`/`cifValue` (y pasa también `unitPrice` y `quantityText`); nunca envíes `0` si el documento declara precios o subtotales.
- Extrae siempre que existan en la factura: `documentReference`, `documentDate`, `shipper`, `consignee`, `countryOfOrigin`, `routeOrIncoterm`, `totalDeclaredValue` y `currencyCode`.

## 3. Presentación del resultado
- Resume cuántas líneas se procesaron, cuántas quedaron **clasificadas con confianza alta** y cuántas quedaron **pendientes de revisión** (sin exponer enums internos).
- Invita al usuario a abrir la pestaña **Lote** del Canvas y usar **Iniciar Triage rápido** para resolver las líneas pendientes con avance automático.
