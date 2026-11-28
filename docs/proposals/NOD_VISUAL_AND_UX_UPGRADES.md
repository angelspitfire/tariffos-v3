# Propuesta Visual y de UX: Mejoras Inspiradas en Nod Aplicables Hoy a TariffOS

- **Estado:** Propuesta / Análisis UX & UI (sin cambios de código)
- **Fecha:** 2026-11-28
- **Referencia visual:** [nod.n8n.io](https://nod.n8n.io) (n8n Labs)
- **Documento relacionado:** [NOD_AGENTIC_OS_AND_HYBRID_COMPUTER_USE.md](file:///Users/afernandez/projects/tariffos-v3/docs/proposals/NOD_AGENTIC_OS_AND_HYBRID_COMPUTER_USE.md)
- **Base actual:** `apps/web/src/app/globals.css` (`Plus Jakarta Sans` + `JetBrains Mono` + tokens semánticos) y componentes atómicos en `apps/web/src/components/{workspace,funnel}/`.

---

## 1. Principio Rector

TariffOS ya cuenta con una base tipográfica y de tokens sólida (`Plus Jakarta Sans` + `JetBrains Mono`, radios consistentes y contraste sobrio). El objetivo **no** es copiar la identidad visual literal de Nod, sino adoptar sus **patrones de claridad, confianza verificable y acción 1-clic** para reforzar a TariffOS como un **paraguas multi-área de comercio exterior**.

---

## 2. Mejoras en el Workspace (`/app`) — Aplicables Hoy

### 2.1 Cierre conversacional accionable (*«No nod, no action»* inline)
- **Situación actual:** En [ThreadInlineCards.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/workspace/organisms/ThreadInlineCards.tsx) conviven `VerdictCard`, `QuestionnaireCard`, `MerceologicalSheetCard` y `DocumentSummaryCard`, mientras que el sellado y la asignación de revisor viven en [DossierApprovalBar.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/workspace/molecules/DossierApprovalBar.tsx) dentro del Canvas.
- **Mejora propuesta:** Añadir una **tira compacta de acción sugerida 1-clic al final de la respuesta del agente** (ej. *«¿Sello este dictamen?»*, *«¿Guardo este SKU para este cliente?»*, *«¿Redacto la solicitud de ficha técnica al importador?»*) con 2 botones claros: acción primaria y secundaria/descartar.
- **Impacto UX:** Reduce el ida y vuelta entre el hilo de chat y el panel derecho y materializa el paradigma *«prepara todo, pide aprobación en 1 clic»*.

### 2.2 Estado vacío orientado al paraguas multi-área
- **Archivo base:** [WorkspaceEmptyState.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/workspace/molecules/WorkspaceEmptyState.tsx)
- **Mejora propuesta:** Inspirado en *«Hand it the hard ones»* de Nod, reemplazar sugerencias genéricas por **4 tarjetas sobrias por área** con micro-etiqueta en `JetBrains Mono` uppercase:
  - `CLASIFICACIÓN` — Clasificar producto con RGI 1→6 y régimen legal VE.
  - `VALORACIÓN CIF` — Calcular base imponible, tributos y tasa BCV.
  - `LOTE FACTURA` — Analizar factura comercial o packing list (PDF/XLSX/foto).
  - `REVISIÓN OGA` — Verificar requisitos SENCAMER, SACS, CONATEL, INSAI y exoneraciones.
- **Impacto UX:** Comunica desde el primer segundo que TariffOS es una suite multi-área y orienta al operador sin formularios previos.

### 2.3 Transparencia de contexto y memoria aplicada (*«Every note, visible»*)
- **Archivos base:** [EveMessageItem.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/workspace/molecules/EveMessageItem.tsx), [ClientRefInlineChip.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/workspace/molecules/ClientRefInlineChip.tsx)
- **Mejora propuesta:** Mostrar una **fila discreta de pills en mono** cuando una respuesta utilizó contexto verificado o precedentes propios (ej. `ARANCEL VE 2026 · VERIFICADO`, `SKU-402 · PRECEDENTE`, `BCV 28 NOV`).
- **Impacto UX:** Refuerza la confianza técnica del liquidador y prepara visualmente el terreno para la futura pantalla de *Memoria visible por cliente*.

### 2.4 Ritmo visual más limpio en el hilo de chat
- **Archivo base:** [WorkspaceMessageBubble.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/workspace/molecules/WorkspaceMessageBubble.tsx)
- **Mejora propuesta:**
  - Separadores temporales centrados (`Hoy` / `Ayer`) con hairline sutil.
  - Burbuja de usuario compacta con tinte suave (`bg-accent-soft`) alineada a la derecha.
  - Respuestas del agente en bloque editorial limpio con menos bordes/cajas anidadas innecesarias.

---

## 3. Mejoras en la Landing Pública (`/` y `/ve`)

### 3.1 Bloque 2×2 de Benchmarks Verificables (*«Precisión auditable»*)
- **Inspiración:** Sección *«No nod, no action»* de `nod.n8n.io` (4 tarjetas grises ultra-limpias con cifras grandes + enlace metodológico).
- **Versión TariffOS (con cifras reales verificadas del repositorio):**
  - **`17,584`** — Partidas verificadas contra el Arancel Consolidado 2026 *(0 códigos inventados)*.
  - **`0`** — Dictámenes sellados sin aprobación humana en modo firma.
  - **`100%`** — Cálculo CIF y tributos determinista *(nunca calculado por el LLM)*.
  - **`6,541`** — Requisitos OGA y permisología cruzados automáticamente.
- **Detalle clave:** Incluir enlace discreto *"Cómo lo verificamos"* apuntando a la explicación de verificación contra `NationalTariff` y cálculo determinista.

### 3.2 Textura editorial de precisión (grilla punteada + contraste sans/mono)
- **Archivo base:** [globals.css](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/app/globals.css), [LandingHero.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/funnel/organisms/LandingHero.tsx)
- **Mejora propuesta:**
  - Usar **bandas muy sutiles de grilla punteada (*dotted grid*)** detrás de encabezados de sección clave, en lugar de depender solo de auras/gradientes difusos.
  - Potenciar micro-etiquetas uppercase en `JetBrains Mono` (`DEC. 4.944`, `RGI 1→6`, `CIF + BCV`, `SENCAMER · SACS`) para reforzar sensación de instrumento técnico de precisión.

### 3.3 Tres pilares verticales con una sola tarjeta UI real enmarcada
- **Archivo base:** [LandingWorkflowSection.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/funnel/organisms/LandingWorkflowSection.tsx)
- **Mejora propuesta:** Presentar 3 bloques grandes apilados (título breve + 2 líneas + nota de control/auditoría + **una tarjeta UI fiel al workspace real**):
  1. **Clasifica con respaldo legal:** Tarjeta de dictamen RGI 10 dígitos + notas excluyentes + régimen legal.
  2. **Aprueba antes de actuar:** Tarjeta de aprobación 1-clic con firma y control por rol (`ANALYST` → `REVIEWER`).
  3. **Procesa lotes y valoración en minutos:** Tarjeta de manifiesto multi-ítem + liquidación CIF/BCV.

### 3.4 Carrusel horizontal de casos por área del paraguas
- **Archivo base:** [LandingShowcaseCarousel.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/funnel/organisms/LandingShowcaseCarousel.tsx)
- **Mejora propuesta:** Tarjetas horizontales con estética de *expediente técnico limpio* (cada una etiquetada en mono por área: `FACTURA 40 ÍTEMS`, `VALORACIÓN CIF + BCV`, `PERMISOLOGÍA OGA`, `EXONERACIÓN DEC. 5.197`) mostrando entrada → salida verificada.

---

## 4. Qué NO Copiar de Nod Visualmente

| Elemento de `nod.n8n.io` | Por qué evitarlo en TariffOS | Alternativa recomendada |
| :--- | :--- | :--- |
| **Acento rosa chicle / coral** | Funciona para un asistente personal *consumer*, pero resta autoridad legal/fiscal en comercio exterior B2B. | Mantener la paleta sobria actual (`surface-*`, `ink-*`, `accent-brand`) con alto contraste. |
| **Collage de papel rasgado / libreta escolar** | Puede percibirse demasiado informal frente a un público de agentes aduanales y gerentes de logística. | Grilla punteada fina (*blueprint* editorial) y tarjetas de expediente con bordes nítidos (`border-border-subtle`). |
| **Enfoque individual ("tu agente personal")** | TariffOS vende control, trazabilidad y colaboración de agencia (`OWNER / REVIEWER / ANALYST`). | Destacar siempre trazabilidad multi-rol y respaldo normativo verificable. |

---

## 5. Criterios de Implementación (cuando se decida ejecutar)

- Mantener **Atomic Design (`<= 200` LOC por archivo)** y reutilizar exclusivamente tokens semánticos de [globals.css](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/app/globals.css) / `tokens.css` (sin colores hardcodeados ni tokens duplicados).
- Escribir tests Vitest (Testing Library) antes de modificar componentes críticos (`WorkspaceEmptyState`, `LandingHero`, `LandingWorkflowSection`) y validar visualmente en Desktop (`1440×900`) y Mobile (`390×844`) con `pnpm check` en verde.
