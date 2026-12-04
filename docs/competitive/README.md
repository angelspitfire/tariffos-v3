# Inteligencia Competitiva Consolidada — Haforis / TariffOS v3

**Última actualización:** 3 de diciembre de 2026  
**Propósito:** Consolidar en un único directorio el análisis de competidores locales, regionales y globales relevantes para el posicionamiento, pricing y roadmap de **Haforis / TariffOS v3**.

---

## 1. Índice de Análisis Individuales

| Documento | Competidor | Mercado | Tipo de amenaza / aprendizaje |
| :--- | :--- | :--- | :--- |
| [tars.md](file:///Users/afernandez/projects/tariffos-v3/docs/competitive/tars.md) | **TARS** (`tarschat.com` — Grupo Silva) | Venezuela + 12 países Américas | **Competidor directo IA local:** valida ticket B2B de \$250–\$350/mes en VE y credibilidad gremial, pero limitado a chat conversacional sin lotes ni motor tributario determinista. |
| [cyberarancel.md](file:///Users/afernandez/projects/tariffos-v3/docs/competitive/cyberarancel.md) | **CyberArancel** (`cyberarancel.net.ve`) | Venezuela | **Competidor tradicional local:** SPA *login-gated* (Materialize CSS + Vite) de consulta arancelaria; sin marketing público, sin precios visibles, sin SEO y sin flujo agéntico ni lotes. |
| [haforis-vs-tariffos-com.md](file:///Users/afernandez/projects/tariffos-v3/docs/competitive/haforis-vs-tariffos-com.md) | **`tariffos.com`** | EE. UU. (HTS / CBP ACE) | **Benchmark de producto y PLG:** 100% determinista sin IA en tasas, fuerte adquisición gratuita sin login (`/scanner`, `/pulso`, API Free + MCP) y auditabilidad criptográfica (`inputHash` SHA-256). |

---

## 2. Matriz Comparativa Consolidada

| Dimensión | **CyberArancel** (`cyberarancel.net.ve`) | **TARS** (`tarschat.com`) | **`tariffos.com`** (US) | **Haforis / TariffOS v3** |
| :--- | :--- | :--- | :--- | :--- |
| **Propuesta central** | Consulta arancelaria web | Chat IA aduanal + informe técnico-legal | Cálculo determinista de aranceles/medidas sobre HS existente + reembolsos ACE | **Estación operativa**: clasificación RGI 1–6 + validación dígito a dígito + liquidación CIF + lotes |
| **Motor de decisión** | Consulta manual en tablas *(inferido)* | LLM / RAG multi-país | 100% determinista por reglas (sin clasificación IA) | **Híbrido:** IA + `pgvector` + RGI 1–6 + `NationalTariff` + motor tributario TS determinista |
| **Paradigma UX** | SPA clásico (Materialize CSS: sidenav + tablas) | Chat conversacional único | Herramientas web client-side + API REST + MCP | **Chat (`assistant-ui`) + Canvas contextual + HITL 1-clic + `BatchManifestView`** |
| **Procesamiento masivo** | No visible públicamente | No (consultas 1 a 1 en chat) | Sí (CSV/XLSX/ACE client-side y API batch hasta 100 líneas) | **Sí:** lotes Excel/CSV durables (Inngest), triage de confianza y exportación |
| **Precios públicos** | No visibles (todo tras login) | \$0 (3 req) / \$30 / **\$250** / \$350 mes · \$4,800/año | Free (500 req/mes API/MCP) + revisión fija \$299 | Funnel SaaS B2B (objetivo agencias \$300+/mes + cuentas Enterprise sin techo artificial) |
| **PLG / SEO / Adquisición** | Nulo (100% *login-gated*) | Bajo-medio (trial 3 consultas + red Grupo Silva / ASOCAV) | **Muy alto:** escáner sin login, Shopify app gratis, feed público, MCP | En construcción (ver olas PLG en [haforis-vs-tariffos-com.md](file:///Users/afernandez/projects/tariffos-v3/docs/competitive/haforis-vs-tariffos-com.md)) |

---

## 3. Mapa Ampliado del Mercado (Referencia Rápida)

| Segmento | Actores | Rango de precios | Qué hacen / Qué les falta frente a Haforis |
| :--- | :--- | :--- | :--- |
| **Consulta tradicional VE** | **CyberArancel**, **SisArm Web**, **IsaTax** | ~\$23–\$40/mes (o oculto tras login) | Digitalizan el arancel y notas, pero son herramientas pasivas sin RGI guiado, sin lotes IA ni flujo pericial. |
| **IA Chat local VE/LATAM** | **TARS** (`tarschat.com`) | \$30 / \$250 / \$350 mes | Buena distribución gremial en VE, pero atrapado en UX de chat 1-a-1 y techo público de \$350/mes. |
| **Software aduanal LATAM** | **AduanaLink** (CO) | ~\$55–\$360/mes | Enfocado en operación de agencia en Colombia; no especializado en Decreto 4.944 VE. |
| **PLG / API / Automatización Global** | **`tariffos.com`** (US), **Broker Genius**, **Gaia Dynamics**, **Zonos**, **TariffPilot** | \$50–\$1,499+/mes | Referentes en *Developer API*, *MCP*, escáneres sin fricción y auditabilidad; `tariffos.com` no clasifica desde cero con RGI 1–6. |

---

## 4. Conclusiones Estratégicas para Haforis / TariffOS v3

1. **En Venezuela, el mercado está dividido entre herramientas pasivas (*CyberArancel*, *SisArm*) y un chatbot (*TARS*):** Ninguno ofrece una estación de trabajo completa con validación dígito a dígito del Decreto 4.944, motor tributario determinista en TypeScript, lotes Excel/CSV durables y dictamen PDF firmable.
2. **Ganar la capa de adquisición sin fricción (aprendizaje de `tariffos.com`):** A diferencia de `cyberarancel.net.ve` (100% cerrado tras login), publicar herramientas gratuitas orientadas a SEO (`/scanner`, `/pulso`) y una capa Developer (`/api/v1/*` + `/api/v1/mcp`) permite captar tráfico orgánico y convertirlo directamente hacia el motor de clasificación RGI 1–6.
3. **Proteger el ticket B2B (\$300+/mes):** No competir en el segmento de \$23–\$40/mes de herramientas de consulta estática; posicionar a Haforis como infraestructura operativa y auditable para agencias de aduanas e importadores frecuentes.
