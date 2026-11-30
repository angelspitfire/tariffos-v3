# Especificación Técnica: `dutyEngine` Agnóstico por Jurisdicción (`Rule-Driven Tax Pipeline`)

- **Estado:** Propuesta técnica (`P0 #2` en [ARCHITECTURE_SUGGESTIONS.md](./ARCHITECTURE_SUGGESTIONS.md))
- **Alcance:** `packages/agent/src/lib/pipeline/` (`duties.ts`, `duty-types.ts`), `packages/shared-types`, `packages/database`

---

## 1. Objetivo

Evolucionar el cálculo actual en `packages/agent/src/lib/pipeline/duties.ts` (que hoy usa `number` IEEE 754 y no recibe `calculationDate`) hacia un **evaluador funcional puro de tuberías fiscales declarativas**, sin conceptos hardcodeados por país (`BCV`, `SENIAT`, `VUCEM`, `TARIC`) y con aritmética decimal exacta (`decimal.js` / `DecimalString`).

| Concepto acoplado | Abstracción agnóstica en `@tariffos/agent` | Ejemplos soportados sin `if (country)` |
| :--- | :--- | :--- |
| Tasa BCV / DOF / BCE | `ExchangeRateSnapshot` (`sourceAuthority`, `rate`, `effectiveFrom`/`effectiveTo`) | Tasa diaria de banco central, boletín aduanero semanal o liquidación 1:1 en USD/EUR. |
| Base CIF fija | `ValuationBasis` (`'CIF' \| 'FOB'`) + ajustes OMC Art. 8 | CIF (Mercosur, Comunidad Andina, UE) y FOB (EE. UU. HTSUS, Canadá, Australia). |
| Tributos fijos | Tubería ordenada `TaxComponentRule[]` | Ad-Valorem (`%`), Específicos (`$/kg`, `$/u`), Cuota fija, Topes min/max (MPF EE. UU., DTA MX), Cascada acumulada (IVA). |
| Decretos / TLC | `AppliedPreferenceOrExemption` (`reductionPct`, vigencia temporal) | T-MEC, Mercosur ACE, cupos o decretos de exoneración total/parcial. |
| Redondeo fijo 2 dec. | `CurrencyPolicy` (`minorUnits`, `stepPrecision`, `roundingMode`) | USD/EUR/VES (`2`), CLP/PYG/JPY (`0`), tasas de cambio (`4–8`). |

---

## 2. Contratos de Dominio Inmutables (`duty-types.ts`)

Todos los montos entran y salen como `DecimalString` (validados con Zod v4, nunca `number` IEEE 754) y cada ejecución exige `calculationDate`.

- `DecimalStr`: `z.string().regex(/^-?\d+(\.\d+)?$/, 'Invalid decimal string')`
- `CurrencyPolicy`: `{ code, minorUnits, stepPrecision, roundingMode }` (`HALF_UP` | `HALF_EVEN` | `DOWN` | `UP`)
- `ExchangeRateSnapshot`: `{ sourceAuthority, fromCurrency, toCurrency, rate, publishedAt, effectiveFrom, effectiveTo? }`
- `TaxComponentRule`: `{ taxCode, label, sequence, baseSelector ('CUSTOMS_VALUE' | 'ACCUMULATED' | 'PHYSICAL_UNIT'), formula ('AD_VALOREM' | 'SPECIFIC' | 'FIXED_FEE'), minCapInValuationCurrency?, maxCapInValuationCurrency? }`
- `AppliedPreferenceOrExemption`: `{ authorityRef, targetTaxCode, reductionPct, effectiveFrom, effectiveTo? }`
- `JurisdictionScheduleSnapshot`: `{ jurisdictionCode, scheduleVersionId, tariffCode, effectiveFrom, effectiveTo?, valuationBasis, statutoryInsuranceRatePct?, valuationCurrency, settlementCurrency, taxes, preferences }`
- `CommercialItemValuationInput`: `{ calculationDate, incoterm, invoiceAmount, originInlandFreight?, internationalFreight?, insuranceAmount?, wtoAdditions?, wtoDeductions?, physicalQuantities? }`

---

## 3. Diseño Modular (`<= 200` líneas por archivo)

Para cumplir la regla de tamaño de módulo del repositorio (`<= 200` LOC):

1. `duty-types.ts` — Esquemas Zod v4 e interfaces de entrada/salida (`TaxStepTrace`, `DutyCalculationResult`).
2. `duty-valuation.ts` — Normalización de Incoterms (`EXW`, `FCA`, `FOB`, `CFR`, `CPT`, `CIF`, `CIP`, `DAP`, `DDP`) hacia `FOB` / `CIF` + ajustes OMC + guardia `assertTemporalValidity`.
3. `duty-engine.ts` — `calculateCustomsDuties(item, schedule, fxSnapshot?)` usando instancia aislada `const EngineDecimal = Decimal.clone({ precision: 34 })`, ejecutando `TaxComponentRule[]` ordenados por `sequence`, aplicando topes `minCap`/`maxCap`, preferencias vigentes y generando `steps: TaxStepTrace[]` para el Canvas/A2UI.
4. `ports/fiscal-context.port.ts` — Puerto hexagonal `FiscalContextResolverPort` (`resolveScheduleAtDate`, `resolveExchangeRateAtDate`) implementado por el adaptador de `@tariffos/database`.

> [!NOTE]
> **Compatibilidad durante la transición:** Mantener `calculateDeterministicDuties` y `calculateFullDuties` como adaptadores/wrappers delegando al nuevo núcleo hasta migrar todos los callers de `apps/web` y `packages/agent`.

---

## 4. Persistencia Inmutable (`calculationSnapshot`)

Al aprobar una tarjeta HITL o cerrar un expediente (`FilingLine` / `DecisionArtifact`), persistir el JSON completo de `DutyCalculationResult` (incluyendo `scheduleVersionId`, `fxApplied` y `steps`) en PostgreSQL. Esto garantiza:
- Inmutabilidad ante cambios futuros de aranceles, exoneraciones o tasas BCV.
- Reproducibilidad legal exacta re-ejecutando `calculateCustomsDuties` con la `calculationDate` original en auditorías.
