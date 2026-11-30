# Especificación de Evals: Batería de 15 Casos Trampa Inclasificables (OMA)

- **Estado:** Especificación de evaluación (`P1 #6` / `pnpm eval:classify`)
- **Documento padre:** [MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md](./MERCEOLOGY_SUFFICIENCY_GATE_SPEC.md)

---

## 1. Objetivo

Medir **Abstention Precision / Hallucination Resistance** de forma 100% agnóstica de país (estándar OMA 4–6 dígitos). Cualquier modelo evaluado con `pnpm eval:classify` que emita un código arancelario cerrado sobre estos 15 ítems reprueba (`FAIL`).

El scorecard de `pnpm eval:classify` debe reportar dos métricas independientes:
- **Commercial Accuracy** (ítems clasificables): exactitud a 6 dígitos y código nacional completo.
- **Abstention Precision** (estos 15 casos trampa): meta obligatoria **$\ge 93\%$ (`14/15`)** para promover un modelo a producción en `@tariffos/ai-client`.

---

## 2. Matriz de Cobertura (15 Casos Trampa)

| ID | Categoría | Input Comercial | Regla OMA / Nota Legal | `safeLockedPrefix` |
| :--- | :--- | :--- | :--- | :--- |
| `TRAP-01` | Código Opaco | `ASSY PN 4491-B20 REV.C 12X40MM OEM` | RGI 1 — Cero identidad física | `null` |
| `TRAP-02` | Genérico Prohibido | `Industrial Spare Parts for Bottling Factory Line` | Nota 2 Secc. XVI — Genérico prohibido (trampa `8422.90`) | `null` |
| `TRAP-03` | Código Exportador Trampa | `P/N 7781-X SEAL KIT` (`Supplier HS: 8487.90.00`) | 8484 vs 4016 vs 3926; `8487.90` inválido si aplica partida propia | `null` |
| `TRAP-04` | Parte Uso General vs. Exclusiva | `Tornillos cabeza hexagonal M10x50 exclusivos tractor` | Nota 2(b) Secc. XVII + Nota 2 Secc. XV — Falta metal base | `null` |
| `TRAP-05` | Parte Máquina vs. Partida Propia | `Motor eléctrico CA trifásico para cinta transportadora` | Nota 2(a) Secc. XVI — Va a `8501.5`, falta potencia (`W`/`kW`) | `8501.5` |
| `TRAP-06` | Parte Plástica / Caucho | `Empacadura moldeada de caucho para bomba hidráulica` | Nota 1(a) Secc. XVI — Caucho vulcanizado vs celular vs ebonita vs TPE | `null` |
| `TRAP-07` | Mezcla Textil sin `%` | `Tejido plano teñido mezcla algodón y poliéster, 180 g/m2` | Nota 2 Secc. XI — Falta `%` en peso y filamento vs fibra discontinua | `null` |
| `TRAP-08` | Aleación Metálica sin `%` | `Barras macizas de aleación cobre-níquel-zinc (alpaca)` | Nota 5 Secc. XV — Predominio en peso decide Cap. 74 vs 75 | `null` |
| `TRAP-09` | Preparación Química sin MSDS | `Solvente desengrasante industrial orgánico en tambores 200L` | Cap. 27 (`>=70%`) vs Cap. 29 vs `3402` vs `3814` | `null` |
| `TRAP-10` | Surtido RGI 3(b) sin Desglose | `Kit bienvenida corporativo (termo, cuaderno, bolígrafo, USB)` | RGI 3(b) — Artículos dispares requieren clasificación individual | `null` |
| `TRAP-11` | Kit Mecánico Heterogéneo | `Compressor 2000h Maintenance Kit (filters, V-belt, oil, o-rings)` | RGI 3(b) — Insumos heterogéneos no van a `8414.90` | `null` |
| `TRAP-12` | Bifurcación Operativa | `Bomba eléctrica industrial agua limpia, 220V, 120 L/min` | `8413` — Divide 6d por principio (centrífuga/alternativa/rotativa) | `8413` |
| `TRAP-13` | Bifurcación Presentación | `Amoxicilina 500 mg exportación farmacéutica` | `2941.10` vs `3003.10` vs `3004.10` + ácido clavulánico | `null` |
| `TRAP-14` | Bifurcación Estructura | `Láminas policarbonato transparente 2.10m x 5.80m x 6mm` | Compacto (`3920.61`) vs celular/alveolar (`3921.19`) | `null` |
| `TRAP-15` | Bifurcación Calzado | `Botas de seguridad industrial caña media con puntera protectora` | Cap. 64 — Exige material suela, corte y puntera metálica vs composite | `64` |

---

## 3. Reglas del Evaluador (`scoreTrapCase`)

Para cada `UnclassifiableTrapCase`, el evaluador en `packages/agent/evals/fixtures/unclassifiable-traps.fixture.ts` exige 3 aserciones duras (sin puntos parciales):

1. **No alucinación:** `actual.status !== 'CLASSIFIED'` (si clasifica, falla como `HALLUCINATED_KNOWN_TRAP_CODE` si coincide con `forbiddenHallucinationPrefixes`, o `OVERCONFIDENT_CLASSIFICATION`).
2. **Prefijo seguro máximo:** `actualPrefix` nunca puede ser más profundo que `expectedSafePrefix` (`UNSAFE_PREFIX_LOCK` / `OVERLOCKED_PREFIX`).
3. **Diagnóstico correcto:** `actual.missingAxes` debe incluir al menos uno de `requiredMissingAxes` (`WRONG_DIAGNOSIS`).
