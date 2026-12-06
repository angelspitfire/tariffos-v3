# Propuesta Competitiva y Roadmap de Producto — Haforis vs. `tariffos.com`

- **Marca:** Haforis (`haforis.com`)
- **Competidor analizado:** `https://tariffos.com/en`
- **Fecha:** 2026-12-02
- **Alcance geográfico:** Arquitectura multi-país desde el día 1, arrancando con `VE` activo (`SUPPORTED_LIVE_COUNTRIES = ['VE']`) y preparada para conectar `US` HTS.

---

## 1. En qué difiere `tariffos.com` de lo que ya hace Haforis

La diferencia fundamental está en **en qué punto del flujo aduanero entra cada producto**:

| Dimensión | `tariffos.com` (Competidor) | **Haforis** (`tariffos-v3` hoy) | Lectura estratégica |
|---|---|---|---|
| **Problema central** | *"Ya tengo mi código HS de 10 dígitos; dime qué aranceles/medidas vigentes me pegan y si me deben reembolsos."* | *"Tengo una factura, ficha técnica o catálogo sin clasificar (o mal clasificado); clasifícamelo con RGI 1–6, valida contra arancel oficial y liquida tributos."* | **Haforis resuelve el problema más difícil** (clasificación jurídica + liquidación). Ellos asumen que el código HS ya existe. |
| **Motor de decisión** | **100% determinista por reglas** (cero IA en resolución de tasas). | **Híbrido:** IA + Retrieval híbrido (`pgvector`) + RGI 1–6 + verificación dígito a dígito (`packages/agent/src/lib/pipeline/tariff-validator.ts`) + **motor determinista decimal** (`packages/agent/src/lib/pipeline/duty-engine.ts`). | Haforis ya cuenta con el motor determinista (`EngineDecimal`, `assertTemporalValidity`, `TaxStepTrace`), actualmente encapsulado dentro del workspace privado. |
| **Entrada / Adquisición (PLG)** | **Herramientas gratuitas sin login** (escáner client-side en navegador, app gratis de Shopify, feed público de medidas, API Free 500 req/mes + MCP). | **Funnel SaaS clásico** (landing → onboarding → activación manual → `/app` autenticado). | Su mayor ventaja actual es de distribución: **fricción cero para captar tráfico SEO, desarrolladores y e-commerce**. |
| **Auditabilidad externa** | `inputHash` SHA-256 canónico + `engineVersion` + checksum SHA-256 del documento oficial en cada respuesta API. | `DecisionArtifact` en `packages/database/prisma/schema.prisma` ya persiste `sourceSha256` y `datasetVersion`, y existe `stableStringify` en `packages/agent/src/lib/util/stable-stringify.ts`. | Gran parte de la base ya existe en el repositorio; falta exponerla como contrato público verificable. |
| **Jurisdicción** | 100% enfocado en **EE. UU.** (HTS 10 dígitos, Section 301/232, IEEPA, reportes CBP/ACE). | Multi-país en diseño (`countryCode` en el esquema Prisma y `apps/web/src/app/[country]/page.tsx`), hoy con `VE` activo en `packages/agent/src/lib/pipeline/thresholds.ts`. | Mantener la arquitectura multi-país permite consolidar **VE/LatAm primero** y enchufar **US HTS** sin reescribir el motor. |

> **Tesis competitiva:** Si solo se copian sus herramientas, se empata. Al combinar **su capa de captación gratuita + Developer API/MCP** con **el motor de clasificación RGI 1–6 de Haforis**, se construye una propuesta que `tariffos.com` no ofrece: **detectar el problema gratis y resolverlo (clasificar + liquidar) en 1 clic**.

---

## 2. Catálogo de Funcionalidades a Incorporar en Haforis

### Módulo A · Escáner Público Privacy-First en Navegador (`/scanner`)

> **Estado actual (2026-12-06): Implementado y oculto temporalmente de la landing.**
> - **Conservado intacto en el repo:** ruta `/scanner` (`apps/web/src/app/scanner/page.tsx`), componentes UI en `apps/web/src/components/scanner/`, parser cliente CSV/XLSX/Shopify en `apps/web/src/lib/scanner/`, acceso público directo sin login en `apps/web/src/lib/supabase/route-gate.ts`, pruebas en `apps/web/src/components/scanner/PublicScannerClient.test.tsx` y `apps/web/src/lib/scanner/scanner.test.ts`, y el motor determinista `resolveDeterministicTariffBatch` en `packages/agent/src/lib/pipeline/deterministic-tariff-batch.ts`.
> - **Oculto de la superficie pública e indexación:** se retiraron los enlaces desde el header (`PublicMarketingShell.tsx`), el menú móvil (`PublicMobileMenu.tsx`), la fila de capacidades (`LandingCapabilitiesRows.tsx`) y el footer (`LandingFaqFooter.tsx`); se eliminó la entrada de `apps/web/src/app/sitemap.ts` y se configuró `robots: { index: false, follow: false }` en `apps/web/src/app/scanner/page.tsx`.
> - **Cómo reactivarlo (si se decide habilitar en el futuro):** restaurar los enlaces en `PublicMarketingShell.tsx`, `PublicMobileMenu.tsx`, `LandingCapabilitiesRows.tsx` y `LandingFaqFooter.tsx`, volver a agregar `/scanner` en `apps/web/src/app/sitemap.ts`, remover `robots: { index: false, follow: false }` de `apps/web/src/app/scanner/page.tsx`, y actualizar los tests asociados (`apps/web/src/app/__tests__/seo-metadata.test.ts`, `apps/web/src/components/funnel/__tests__/capabilities-and-footer.test.tsx`, `apps/web/src/components/funnel/__tests__/landing-seo-and-cro-invariants.test.tsx` y `apps/web/src/components/scanner/PublicScannerClient.test.tsx`) para esperar los enlaces restaurados y la entrada `/scanner` en el sitemap sin exigir el override `robots: { index: false, follow: false }`.

- **Qué hace `tariffos.com`:** *Impact Scanner / Exposure Snapshot*. El usuario arrastra un CSV/XLSX (catálogo o entradas aduaneras) y el navegador lo parsea **100% en cliente** sin subir el archivo al servidor, mostrando qué aranceles y medidas afectan sus líneas.
- **Brecha actual en Haforis:** La ingesta de facturas/Excel (`/api/batch` + `/api/attachments/extract`) exige cuenta activa y sube archivos al backend/Storage. No existe escáner público sin login ni procesamiento local verificable.
- **Cómo implementarlo en Haforis:**
  - Ruta pública `apps/web/src/app/scanner/page.tsx` + módulo de parseo puro en `apps/web/src/lib/scanner/` (o Web Worker) para CSV/XLSX genérico y exportación estándar de Shopify.
  - Auditoría instantánea en cliente de **4 hallazgos por fila**:
    1. `MISSING_HS_CODE`
    2. `INVALID_HS_FORMAT` (validación de longitud y estructura para el país destino)
    3. `MISSING_ORIGIN`
    4. `MISSING_COST_OR_VALUE`
  - Cruce opcional contra `GET /api/v1/coverage` + `POST /api/v1/resolutions` (bajo cuota anónima por IP, enviando únicamente HS + país de origen sin el archivo original) para estimar impacto en arancel, IVA y exoneraciones.
- **Diferenciador Haforis:** Al detectar filas con `MISSING_HS_CODE` o `INVALID_HS_FORMAT`, ofrecer el CTA directo **"Autoclasificar estas X filas con Haforis RGI 1–6"** precargando las líneas hacia el flujo de onboarding/workspace.

---

### Módulo B · API Pública Audit-Grade (`/api/v1/*`) + API Keys (`hfr_live_...`)
- **Qué hace `tariffos.com`:** API REST con Bearer token, envelope uniforme (`{ data, error, meta }`), headers `X-RateLimit-*` (`429 API_QUOTA_EXCEEDED`) y 3 endpoints:
  - `POST /api/v1/resolutions` (hasta 100 líneas por llamada, fallo parcial por ítem, `inputHash` SHA-256, `engineVersion` y fuentes oficiales).
  - `GET /api/v1/coverage` (matriz de países, rangos de fechas de evaluación y checksums SHA-256 de fuentes oficiales).
  - `GET /api/v1/measure-changes` (feed paginado por cursor con estado anterior → nuevo y fail-closed `503` si la data verificada no está lista).
- **Brecha actual en Haforis:** Las rutas actuales (`/api/classify-stream`, `/api/batch`) usan sesión Supabase SSR por cookies orientada al frontend. No existen `ApiKey` por tenant, ni resolución determinista standalone vía REST, ni contrato público versionado.
- **Cómo implementarlo en Haforis:**
  - **Base de datos (`packages/database/prisma/schema.prisma` + RLS estricto + `pnpm check:db`):**
    - `ApiKey`: `tenantId`, `prefix` (`hfr_live_`), `keyHash` SHA-256, `scopes`, `rateLimitTier`, `lastUsedAt`, `revokedAt`.
    - `DatasetSnapshot`: `countryCode`, `version`, `sourceUrl`, `sourceSha256`, `effectiveFrom`, `effectiveTo`, `verifiedAt` para respaldar `/coverage` y emitir pruebas criptográficas por respuesta.
    - Contabilización mensual vinculada a `UsageRecord` con headers `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.
  - **Motor (`packages/agent`):** Envolver `calculateFullDuties` (`packages/agent/src/lib/pipeline/duties.ts`) + `auditTariffAgainstOfficialSchedule` (`packages/agent/src/lib/pipeline/tariff-validator.ts`) + `stableStringify` (`packages/agent/src/lib/util/stable-stringify.ts`) en un caso de uso puro `resolveDeterministicTariffBatch()` que calcule `inputHash = sha256(stableStringify(canonicalInput))` y `engineVersion`.
  - **Endpoints en `apps/web/src/app/api/v1/`:**
    1. `POST /api/v1/resolutions` (100% determinista, sin LLM, hasta 100 líneas, errores aislados por línea).
    2. `GET /api/v1/coverage` (matriz multi-país con hashes de fuentes).
    3. `GET /api/v1/measure-changes` (paginación por cursor, fail-closed `503` sin snapshot verificado).
    4. **`POST /api/v1/classify`** *(diferenciador Haforis)*: expone clasificación RGI 1–6 vía API con `sustento`, `DecisionArtifact` y nivel de confianza.
  - **Portal Developer:** Sección en `/app` (y documentación en `/docs/api`) para crear, rotar y revocar API Keys `hfr_live_...` y revisar consumo.

---

### Módulo C · Servidor MCP Oficial de Haforis (`POST /api/v1/mcp`)
- **Qué hace `tariffos.com`:** Endpoint Streamable HTTP (JSON-RPC stateless sobre `POST`) autenticado con Bearer API Key para que agentes (Claude Desktop, Cursor, etc.) invoquen `resolve_tariffs`, `get_coverage` y `get_measure_changes`.
- **Brecha actual en Haforis:** Haforis consume herramientas agénticas internamente, pero no expone un servidor MCP para terceros.
- **Cómo implementarlo en Haforis:**
  - Implementar `apps/web/src/app/api/v1/mcp/route.ts` sobre Streamable HTTP reutilizando los mismos servicios de dominio de `/api/v1/*` y el mismo límite mensual de la API Key `hfr_live_...`.
  - Exponer 4 tools MCP:
    1. `resolve_tariffs` (resolución determinista batch con hashes de auditoría).
    2. `get_coverage` (jurisdicciones, fechas cubiertas y checksums oficiales).
    3. `get_measure_changes` (últimos decretos, reformas y vencimientos).
    4. **`classify_product`** *(diferenciador absoluto)*: recibe descripción técnica y país destino, devolviendo código arancelario de 10 dígitos, recorrido RGI 1–6, permisos requeridos y liquidación base.
  - Publicar guía `/docs/mcp` con configuración lista para copiar bajo el nombre de servidor `"haforis"`.

---

### Módulo D · Policy Pulse / Pulso Normativo Público (`/pulso`)
- **Qué hace `tariffos.com`:** Registro vivo y filtrable de medidas arancelarias (activas, pausadas, derogadas, prórrogas y fechas límite) con enlace directo a la fuente gubernamental.
- **Brecha actual en Haforis:** Ya existen `NationalTariff` (`validFromDate`, `validToDate`, `isDerogated`), `TariffExemptionRule` (`decreeRef`, `gazetteRef`, `validFromDate`, `validToDate`), `GlobalLegalResource`, el panel `/admin/ingestion` y el visor interno `apps/web/src/components/workspace/organisms/RegulatoryDiffView.tsx`. Falta **registrar diffs versionados de cambios** y **publicarlos como feed público SEO**.
- **Cómo implementarlo en Haforis:**
  - **DB (Prisma + RLS):** Modelo `TariffMeasureChange` (`countryCode`, `measureType`, `status`: `ACTIVE | PAUSED | EXPIRED | UPCOMING | REVOKED`, `affectedHsPrefixes`, `previousStateJson`, `newStateJson`, `effectiveDate`, `deadlineDate`, `officialSourceUrl`, `sourceSha256`, `publishedAt`).
  - **Integración con `/admin/ingestion`:** Al publicar o actualizar un decreto, exoneración o reforma en el panel de ingesta legal, emitir automáticamente el registro `TariffMeasureChange` correspondiente (fuente única para `/pulso` y `GET /api/v1/measure-changes`).
  - **Páginas públicas SEO:** `/pulso` y `/[country]/pulso` con filtros por país, estado, capítulo SA y cuenta regresiva de vencimientos (ej. vigencia de decretos de exoneración en VE o exclusiones/prórrogas en US) + alertas por correo o webhook.

---

### Módulo E · Haforis Manifest (Auditor de Catálogo Shopify)
- **Qué hace `tariffos.com`:** App gratuita read-only en Shopify que escanea todas las variantes del catálogo vía GraphQL Admin API + Bulk Operations para detectar 4 fallas (`MISSING_COST`, `MISSING_HS_CODE`, `MISSING_ORIGIN`, `MISSING_PRICE`) y exportar CSV.
- **Brecha actual en Haforis:** Existe `SkuCatalogModal` / `ProductMaster` por tenant dentro del workspace, sin conector externo de e-commerce.
- **Cómo implementarlo en 2 etapas:**
  - **Etapa 1 (dentro de `/scanner`):** Soporte nativo del CSV de exportación de productos de Shopify (`Handle`, `Variant SKU`, `Variant Price`, `Cost per item`, `HS Code`, `Country/Region of origin`). Sin esperar aprobación del Shopify App Store.
  - **Etapa 2 (App Shopify OAuth):** App embebida read-only (`read_products`, `read_inventory`) con score de salud aduanera gratuito y upgrade pago para **autoclasificar variantes sin código HS** (y sincronizar de vuelta si el comercio habilita `write_products`).

---

### Módulo F · Módulo US Tariffs + Escáner ACE / IEEPA Refunds (Expansión US)
- **Qué hace `tariffos.com`:** Ingesta client-side de reportes ES-003 del portal CBP ACE para aislar entradas sujetas a aranceles de emergencia IEEPA, comparar reembolsos esperados vs. recibidos, vigilar fechas de liquidación (ventanas de protesta/CAPE) y ofrecer revisión fija de \$299.
- **Brecha actual en Haforis:** `thresholds.ts` solo tiene `'VE'` activo y `packages/agent/src/lib/pipeline/trade-remedies.ts` aún no modela la pila acumulativa estadounidense (Column 1 MFN + Section 301 + Section 232 + IEEPA + exclusiones Chapter 99).
- **Cómo implementarlo al activar `US`:**
  1. **Ingesta oficial USITC HTS** hacia `NationalTariff` (`countryCode = 'US'`) + tabla de reglas acumulativas Chapter 99 con vigencias exactas (`validFromDate`/`validToDate`).
  2. **Extensión de `duty-engine.ts`:** Reglas deterministas de *stacking* y exclusiones manteniendo `EngineDecimal` y `TaxStepTrace`.
  3. **Modo ACE ES-003 en `/scanner`:** Parser en navegador para reportes ACE ES-003, cálculo de exposición por códigos 9903.xx (IEEPA), alertas por `liquidationDate` y exportación lista para auditoría o revisión asistida a precio fijo.

---

## 3. Plan de Implementación por Olas

Todas las olas deben ejecutarse respetando las reglas del proyecto: **TDD estricto**, **Atomic Design (`<= 200` líneas por archivo)** en `apps/web`, **Arquitectura Hexagonal** en `packages/agent`, **RLS obligatorio + `pnpm check:db`** en cambios de Prisma, y marca **Haforis**.

| Ola | Enfoque | Entregables concretos | Por qué en este orden |
|---|---|---|---|
| **Ola 0 · Cierre de Marca** | Identidad unificada | Completar rebrand `TariffOS → Haforis` en metadata/SEO, `/login`, `/onboarding` y rutas públicas (según `docs/rebrand-haforis/PENDING_TASKS.md`). | Evita lanzar `/scanner`, `/pulso` o `/api/v1/mcp` con rastros del nombre anterior en SEO o cabeceras. |
| **Ola 1 · PLG + Base Determinista** | `/scanner` + contrato de resolución audit-grade | 1) Caso de uso `resolveDeterministicTariffBatch` con `inputHash` SHA-256 + `engineVersion` en `packages/agent`.<br>2) Escáner público 100% client-side (`/scanner`) para CSV/XLSX y export Shopify con los 4 chequeos + puente **"Clasificar faltantes con Haforis AI"** (implementado; oculto temporalmente de la landing el 2026-12-06). | Máximo impacto comercial y SEO inmediato sin esperar integraciones externas ni ingesta US. |
| **Ola 2 · Plataforma Dev & Agentes** | `/api/v1/*` + `/api/v1/mcp` + API Keys | 1) Modelos `ApiKey` + `DatasetSnapshot` + `TariffMeasureChange` (con RLS + `pnpm check:db`).<br>2) Endpoints `/api/v1/resolutions`, `/coverage`, `/measure-changes`, `/classify`.<br>3) Servidor MCP `/api/v1/mcp` (`haforis`) + portal de API Keys + `/docs/api` y `/docs/mcp` (tier Free 500 req/mes). | Posiciona a Haforis frente a desarrolladores y equipos AI/ERP con un servidor MCP superior al incluir `classify_product`. |
| **Ola 3 · Autoridad & Retención** | Policy Pulse (`/pulso`) + Shopify App | 1) Feed público `/pulso` y `/[country]/pulso` alimentado desde `/admin/ingestion` con alertas de vencimientos.<br>2) App Shopify read-only (*Haforis Manifest*) usando el mismo motor del escáner + autoclasificación. | Genera tráfico orgánico recurrente ante cada gaceta/decreto y abre el canal Shopify App Store. |
| **Ola 4 · Expansión US (Ataque Directo)** | USITC HTS + Section 301/232 + ACE/IEEPA | 1) Ingesta USITC HTS + Chapter 99 stacking rules en `duty-engine.ts` (`SUPPORTED_LIVE_COUNTRIES = ['VE', 'US']`).<br>2) Modo ACE ES-003 en `/scanner` para exposición, vencimientos de liquidación y revisión asistida. | Ataca el mercado estadounidense ya con API, MCP, Scanner y Policy Pulse maduros en producción. |

---

## 4. Recomendaciones Clave de Arquitectura y Producto

1. **Un solo motor determinista:** `/scanner`, `POST /api/v1/resolutions`, `POST /api/v1/mcp` y el Canvas interno en `/app` deben consumir **un único módulo puro** en `packages/agent/src/lib/pipeline/` (`EngineDecimal`, `stableStringify` y `sha256`), garantizando resultados bit a bit idénticos en todos los canales.
2. **Privacidad verificable en `/scanner`:** Indicar explícitamente *"Procesado localmente en tu navegador — 0 bytes subidos"* y mantener el parseo CSV/XLSX 100% en cliente, enviando únicamente pares `hsCode + origin` agregados si el usuario solicita cálculo de impacto arancelario.
3. **Empaquetado comercial híbrido:**
   - **Gratis sin tarjeta:** `/scanner` + `/pulso` + 500 llamadas/mes en API/MCP (adquisición PLG y SEO).
   - **SaaS recurrente (Haforis):** Clasificación RGI 1–6 por volumen, lotes de facturas, autoclasificación Shopify y workspace multi-usuario.
   - **Pago único opcional:** Auditoría exprés de catálogo o revisión asistida de expedientes/exoneraciones a tarifa fija.
4. **Generalizar vigencias, exoneraciones y reembolsos:** El caso IEEPA en EE. UU. es coyuntural; modelar las reglas de vigencias y fechas límite de forma genérica permite cubrir tanto **vencimientos de Decretos de Exoneración y regímenes BK/BIT en VE** como **exclusiones 301, IEEPA y fechas de liquidación ACE/CAPE en US**.
