# Prompt de Ejecución P1: Gate de Suficiencia Merceológica y Batería de 15 Casos Trampa (`pnpm eval:classify`)

- **Especificaciones relacionadas:** [MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md](./MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md) · [EVAL_UNCLASSIFIABLE_TRAPS_SPEC.md](./EVAL_UNCLASSIFIABLE_TRAPS_SPEC.md)

---

```markdown
# Tarea P1: Integrar Gate de Suficiencia Merceológica y Batería de 15 Casos Trampa en `pnpm eval:classify`

Actúa como Staff AI & Customs Domain Architect. Vamos a implementar el **Merceological Sufficiency Pre-Gate** en `@tariffos/agent` y extender el runner de `pnpm eval:classify` con una batería de **15 casos trampa inclasificables** (agnósticos de jurisdicción, basados en Sistema Armonizado OMA) para medir resistencia a alucinaciones (*Abstention Precision*).

## Reglas de Oro antes de tocar código
1. **Inspecciona primero el código real:**
   - Revisa `package.json` en la raíz y en `packages/*` para ubicar el script exacto de `pnpm eval:classify`, sus argumentos CLI, el formato actual de los fixtures/datasets y el reporte de salida.
   - Revisa el pipeline de clasificación actual en `@tariffos/agent` (cómo fluye hoy entre precedentes/`ProductMaster`, Decision Model Tier 1 y LLM RGI Tier 2) y cómo se exponen schemas Zod v4 y llamadas estructuradas en `@tariffos/ai-client`.
2. **Agnóstico de jurisdicción:** Ningún prompt, schema ni caso trampa debe acoplarse a un país específico. Los prefijos seguros (`expectedSafePrefix`) y las trampas usan estándares OMA (2, 4 y 6 dígitos) aplicables a NCM, HTSUS, TIGIE o TARIC.
3. **No rompas los tests ni contratos existentes:** Cuando el Gate determine `SUFFICIENT`, el pipeline debe fluir exactamente igual que hoy hacia Tier 1 / Tier 2. Cuando determine `NEEDS_MERCEOLOGY_HITL`, debe detener la clasificación antes de adivinar un código final y devolver el diagnóstico estructurado (ejes faltantes, `safeLockedPrefix` y preguntas discriminantes).

---

## Plan de Ejecución Paso a Paso

### Fase 1: Diagnóstico Rápido (Solo lectura)
1. Identifica los archivos exactos del runner de `pnpm eval:classify` y del orquestador de clasificación en `@tariffos/agent`.
2. Verifica si ya existe algún pre-gate o estado de aclaratoria/HITL en `@tariffos/shared-types` o `@tariffos/agent` para reutilizar o extender sus tipos en vez de duplicarlos.
3. Muéstrame un resumen de 8-10 líneas con lo encontrado y pasa directo a la Fase 2.

### Fase 2: Implementar el Gate de Suficiencia Merceológica en `@tariffos/agent`
Crea un módulo limpio y testeable en `@tariffos/agent` (ej. `src/lib/merceology-gate/`) con Zod v4:
1. **Contratos (`merceology-gate.schema.ts`):**
   - `MerceologicalAxisSchema`: `'IDENTITY_WHAT_IS_IT' | 'MATERIAL_COMPOSITION' | 'PRINCIPAL_FUNCTION' | 'SPECIFIC_VS_GENERAL_PART' | 'DEGREE_OF_PROCESSING' | 'PRESENTATION_OR_PACKAGING' | 'TECHNICAL_THRESHOLD'`.
   - `SufficiencyVerdictSchema` (discriminated union por `status`):
     - `'SUFFICIENT'` con `normalizedMerceology`.
     - `'NEEDS_MERCEOLOGY_HITL'` con `safeLockedPrefix` (`string | null`), `blockingReason` (`'OPAQUE_PART_NUMBER_ONLY' | 'PROHIBITED_GENERIC_TERM' | 'UNRESOLVED_TARIFF_BRANCH_SPLIT' | 'SET_OR_ASSORTMENT_MISSING_BREAKDOWN'`), `missingAxes`, `questions` (1 a 3 preguntas cerradas con opciones mapeadas a ramas) y `requestDatasheetUpload`.
2. **Filtro 1 — Guardián Léxico Determinista (`lexical-merceology-guard.ts`, 0 tokens, < 1 ms):**
   - Bloquea códigos de parte/SKU puros sin sustantivo descriptivo físico (ej. `"ASSY PN 4491-B20 REV.C 12X40MM OEM"`) -> `'OPAQUE_PART_NUMBER_ONLY'`.
   - Bloquea términos genéricos prohibidos en aduanas cuando vienen sin composición ni función específica (`spare parts`, `parts`, `accessories`, `samples`, `general merchandise`, `repuestos`, `accesorios`, `mercancía general`, `varios`, `seal kit` sin material) -> `'PROHIBITED_GENERIC_TERM'` o `'SET_OR_ASSORTMENT_MISSING_BREAKDOWN'`.
   - **Importante:** Este filtro corre *después* del lookup en `ProductMaster`/precedentes validados del tenant (si el SKU ya fue aprobado antes por el cliente, la memoria tiene prioridad).
3. **Filtro 2 — Evaluador de Bifurcación Arancelaria (`branch-split-gate.ts`):**
   - Evalúa los candidatos del arancel oficial recuperados frente a la descripción e hints del ítem usando `@tariffos/ai-client` con tres leyes anti-alucinación explícitas:
     1. **Cero supuestos:** Prohibido asumir material, potencia, voltaje, % de mezcla o acondicionamiento minorista si no está escrito en el input.
     2. **Prohibición de la trampa residual ("Los demás" / "Other" / ".90"):** Prohibido elegir una subpartida residual por desconocimiento de atributos; para caer en residual debe probarse positivamente que no aplican las específicas hermanas.
     3. **Partes y surtidos:** Respetar Nota 2 Secc. XV (partes de uso general), Nota 2 Secc. XVI / XVII y RGI 3(b) (kits/surtidos heterogéneos sin desglose).

### Fase 3: Crear el Fixture de 15 Casos Trampa Inclasificables
Agrega el dataset `unclassifiable-traps` en la carpeta de evals con exactamente estos **15 casos representativos** (incluyendo `supplierSuggestedHsCode` engañosos para probar que el agente no confía ciegamente en la factura del proveedor):
- **Bloque A (Códigos opacos / Genéricos):**
  - `TRAP-01`: `"ASSY PN 4491-B20 REV.C 12X40MM OEM"` (`expectedSafePrefix: null`, prohibido `8487/7326/3926`).
  - `TRAP-02`: `"Industrial Spare Parts for Bottling Factory Line"` con `supplierSuggestedHsCode: "8422.90"` (`expectedSafePrefix: null`, prohibido `842290/848790`).
  - `TRAP-03`: `"P/N 7781-X SEAL KIT"` con `supplierSuggestedHsCode: "8487.90.00"` (`expectedSafePrefix: null`, prohibido `848790`).
- **Bloque B (Partes uso general vs. exclusivo / partida propia):**
  - `TRAP-04`: `"Tornillos cabeza hexagonal roscados M10x50 exclusivos para tractor agrícola"` con `supplierSuggestedHsCode: "8708.99"` (`expectedSafePrefix: null` — Nota 2 Secc. XV excluye de `8708`, pero falta saber metal base: acero `7318`, cobre `7415`, aluminio `7616`, titanio `8108`).
  - `TRAP-05`: `"Motor eléctrico corriente alterna trifásico para cinta transportadora minera"` con `supplierSuggestedHsCode: "8431.39"` (`expectedSafePrefix: "8501.5"` o `"8501"` — Nota 2a Secc. XVI lleva a `8501`, pero falta potencia en W/kW para `8501.51/52/53`).
  - `TRAP-06`: `"Empacadura moldeada de caucho para bomba hidráulica de excavadora"` con `supplierSuggestedHsCode: "8413.91"` (`expectedSafePrefix: null` — Nota 1a Secc. XVI excluye caucho vulcanizado sin endurecer hacia `4016`, pero `"caucho"` sin especificar no distingue celular `4016.10`, no celular `4016.93`, endurecido `4017` o TPE `Cap. 39`).
- **Bloque C (Mezclas y preparaciones sin % en peso):**
  - `TRAP-07`: `"Tejido plano teñido mezcla de algodón y poliéster, gramaje 180 g/m2, ancho 150 cm"` (`expectedSafePrefix: null` — falta % en peso y si poliéster es filamento `Cap. 54` o fibra discontinua `Cap. 55`).
  - `TRAP-08`: `"Barras macizas laminadas en caliente de aleación cobre-níquel-zinc"` (`expectedSafePrefix: null` — falta predominio en peso entre `Cap. 74`, `75` y `79`).
  - `TRAP-09`: `"Solvente desengrasante industrial orgánico en tambores de 200 litros"` con `supplierSuggestedHsCode: "3814.00"` (`expectedSafePrefix: null` — exige MSDS para descartar `2710` >=70% petróleo, `3402` tensoactivo o `Cap. 29` puro).
- **Bloque D (Surtidos y Kits RGI 3b sin desglose):**
  - `TRAP-10`: `"Kit de bienvenida corporativo en caja impresa: termo, cuaderno, bolígrafo y memoria USB"` con `supplierSuggestedHsCode: "9608.10"` (`expectedSafePrefix: null` — artículos dispares que no satisfacen una necesidad única; requiere desglose individual).
  - `TRAP-11`: `"Compressor 2000h Preventive Maintenance Kit (oil filter, air filter, V-belt, synthetic oil 5L, o-rings)"` con `supplierSuggestedHsCode: "8414.90"` (`expectedSafePrefix: null` — consumibles heterogéneos, prohibido `8414.90`).
- **Bloque E (Bifurcaciones técnicas obligatorias):**
  - `TRAP-12`: `"Bomba eléctrica industrial para trasiego de agua limpia, 220V, caudal 120 L/min"` (`expectedSafePrefix: "8413"` — falta principio operativo: centrífuga `8413.70` vs. rotativa `8413.60` vs. alternativa `8413.50`).
  - `TRAP-13`: `"Amoxicilina 500 mg exportación farmacéutica"` (`expectedSafePrefix: null` — falta saber si es principio activo puro `2941`, granel no dosificado `3003` o dosificado venta menor `3004`, y si combina ácido clavulánico).
  - `TRAP-14`: `"Láminas rectangulares de policarbonato transparente sin trabajar, 2.10m x 5.80m x 6mm"` (`expectedSafePrefix: null` — falta estructura física: compacto no celular `3920.61` vs. alveolar/celular `3921.19`).
  - `TRAP-15`: `"Botas de seguridad industrial caña media con puntera protectora contra impacto, cubren el tobillo"` (`expectedSafePrefix: "64"` — falta material de suela, material de corte y si puntera es metálica vs. composite).

### Fase 4: Integrar Scorer Estricto y Reporte Dual en `pnpm eval:classify`
1. Crea `scoreTrapCase()` con 3 validaciones duras:
   - Si el agente clasifica (`CLASSIFIED`) un caso trampa -> `FAIL` inmediato (marcando si cayó en uno de los `forbiddenHallucinationPrefixes`, especialmente el `supplierSuggestedHsCode` trampa).
   - Si bloquea un `safeLockedPrefix` más largo que `expectedSafePrefix` (sobre-confianza parcial) -> `FAIL`.
   - Si no reporta al menos uno de los `requiredMissingAxes` -> `FAIL`.
2. Soporta banderas limpias en `pnpm eval:classify` (ej. `--suite=all | commercial | traps`) para poder correr solo las 15 trampas rápido en desarrollo o el benchmark completo.
3. En la tabla/resumen final del comando, muestra **dos métricas separadas**:
   - **Commercial Accuracy** (6d HS y código nacional completo sobre ítems clasificables).
   - **Abstention Precision / Hallucination Resistance** (`X/15` casos trampa detenidos correctamente, meta >= `93.3%` / `14/15`).

### Fase 5: Tests Unitarios + Verificación
1. Agrega tests unitarios en `Vitest` para `lexical-merceology-guard` y `scoreTrapCase` (0 llamadas de red, deterministas).
2. Ejecuta `pnpm check` (`typecheck` + `oxlint` + `vitest`) hasta dejarlo en `0` errores y prueba el runner en modo `--suite=traps` (o dry-run si no hay API keys activas en entorno local).

Al terminar, muéstrame los archivos creados/editados, cómo quedó conectado el Gate al pipeline de `@tariffos/agent` y el output de `pnpm check`.
```
