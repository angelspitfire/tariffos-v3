# Propuesta Arquitectónica: TariffOS como «OS Aduanal» Multi-Área con Modelo Nod, Vault Zero-Trust y Computer Use Híbrido

- **Estado:** Propuesta / Análisis Estratégico (sin cambios de código)
- **Fecha:** 2026-11-28
- **Referencia de paradigma:** [nod.n8n.io](https://nod.n8n.io) (n8n Labs — *«No nod, no action»*, tareas programadas, memoria visible y Vault aislado)
- **Base actual del repositorio:** `apps/web` (`Next.js 16` + `assistant-ui` + `ProcessHubView`), `agent/` (`Eve` runtime), `Inngest v4`, `packages/agent`, `packages/database` (`Supabase` + `Prisma` + `pgvector`).

---

## 1. Tesis de Producto: De Herramienta de Clasificación a Paraguas «OS Aduanal»

La intención de **TariffOS** es operar como un **paraguas unificado de herramientas de comercio exterior**, donde la clasificación arancelaria es solo una de las áreas junto con valoración aduanera, permisología OGA, beneficios fiscales/origen y auditoría documental.

Para evitar caer en el modelo de **ERP fragmentado** (múltiples pantallas desconectadas donde el operador re-digita la misma factura), TariffOS adopta el paradigma operativo de **Nod** sobre una base **SaaS Web multi-rol**:

1. **Un solo punto de entrada:** El documento o solicitud entra por Chat, Email o WhatsApp; el orquestador (`Eve` + `System 1`) activa las áreas especializadas sobre el **mismo expediente y la misma memoria del cliente**.
2. **«No nod, no action» (Autonomía supervisada):** El agente ejecuta toda la carpintería técnica y administrativa en segundo plano, pero **se detiene obligatoriamente** antes de cualquier acción legal, fiscal, financiera o externa para pedir aprobación 1-clic.
3. **Núcleo determinista:** Cada área combina razonamiento LLM con motores deterministas verificables (`NationalTariff`, cálculos CIF/OMC en TypeScript puro, cruces documentales exactos).
4. **Arquitectura híbrida para la última milla:** **Cerebro multi-rol en la nube** + **Companion Local opcional con Vault Zero-Trust** para ejecutar **Computer Use** sobre portales y aplicaciones externas con credenciales delicadas (SIDUNEA, portales OGA, ERPs locales sin API).

---

## 2. Mapa de Áreas del Paraguas (Skills Enchufables)

Todas las áreas comparten `ProcessHubView`, `Client`, `ProductMaster`, `Approval Gate` y el panel derecho contextual (`WorkspaceCanvasPane`):

| Área del Paraguas | Skill / Motor (`agent/skills/` + `packages/agent/`) | Vista Contextual en Canvas (`A2UI`) | Estado Actual |
| :--- | :--- | :--- | :--- |
| **1. Clasificación Arancelaria** | `ve-rgi-classification` + `chat-manifest-analysis` (RGI 1→6, 10 dígitos, `NationalTariff` + HNSW) | `DossierView`, `BatchManifestTriageView`, `RgiPathAndComparatorView` | Operativo |
| **2. Valoración Aduanera** | `cif-duty-liquidation` → evolucionar a **Valoración OMC (Métodos 1→6)**: ajustes art. 8, vinculación, regalías, prorrateo flete/seguro por peso/valor, tasa BCV | `DutyCalculatorView` → *Hoja de Valoración y Prorrateo* | Base operativa (por profundizar) |
| **3. Permisología y OGA/PGA** | `oga-compliance-review` (`PermitType` + `HsPermitRequirement`: SENCAMER, SACS, CONATEL, INSAI, MINEC) | Bloque OGA + *Checklist de Recaudos y Vigencias* | Base operativa |
| **4. Beneficios Fiscales y Origen** | Motor de exoneraciones (`TariffExemptionRule`, Decreto N° 5.197, BK/BIT) + acuerdos preferenciales (ALADI/MERCOSUR/CAN) y reglas de origen | *Comparador de Ahorro Fiscal y Requisitos de Origen* | Reglas VE sembradas |
| **5. Auditoría Documental Pre-Despacho** | Cruce determinista **Factura Comercial vs. Packing List vs. BL/AWB vs. Certificado de Origen** (detecta discrepancias de peso, bultos, cantidades o montos antes de declarar) | *Matriz de Discrepancias Documentales* | Propuesto |
| **6. Operación Externa (Computer Use)** | Orquestación de tareas en portales/apps externas con aprobación previa y Vault aislado | `LiveComputerView` (stream en vivo + bitácora + *Human Takeover*) | Propuesto |

---

## 3. Arquitectura Híbrida: Cerebro SaaS + Companion Local con Vault & Computer Use

```mermaid
flowchart LR
  subgraph Channels["Canales e Ingesta Externa"]
    EM["Email Inbox (Facturas / BL)"]
    WA["WhatsApp / Telegram"]
    GD["Google Drive / n8n Webhooks"]
  end

  subgraph Cloud["TariffOS Cloud Core (Next.js 16 + Eve + Inngest v4 + Supabase)"]
    UI["Workspace Nod-Style\nChat · Procesos · Vigilancias · Memoria · Canales · Uso"]
    GATE["Approval Gate (No nod, no action)\n1-clic Aprobar · Editar · Rechazar"]
    EVE["Eve Runtime (agent/)\nSkills Multi-Área + Inyección de Memoria"]
    INN["Inngest v4 Durable Engine\nWatchers Cron · Brief Diario · Lotes · Pausas HITL"]
    MEM["Memoria Visible\nAgentMemoryNote + ProductMaster + CustomRules"]
    SBX["Cloud Sandbox (Opcional)\nPortales públicos sin credenciales sensibles"]
  end

  subgraph Local["TariffOS Companion Local (PC / Servidor de la Agencia)"]
    VAULT["Zero-Trust Local Vault\nWindows Credential Manager / macOS Keychain"]
    MASK["Redactor Visual Anti-Fuga\nCensura campos sensibles antes de screenshots"]
    CU["Hybrid Computer Use Engine\n1. Playwright/DOM · 2. Visual CUA · 3. Rutinas"]
    APPS["Apps Externas de la Agencia\nSIDUNEA · SENCAMER · SACS · Profit/Saint · Carpetas"]
  end

  EM --> INN
  WA --> EVE
  GD --> INN
  INN --> GATE
  EVE --> GATE
  MEM <--> EVE
  UI <--> GATE
  UI <--> EVE
  GATE -->|"Portales públicos"| SBX
  GATE -->|"WebSocket saliente + JSON firmado + alias vault://"| CU
  VAULT -.->|"Inyección directa (nunca al LLM ni a la nube)"| CU
  CU --> MASK
  MASK -.->|"Screenshots redactados"| EVE
  CU --> APPS
```

### Garantías de Seguridad del Vault (Inspirado en Nod)
1. **Zero-Trust respecto a la nube:** Las contraseñas de SIDUNEA, SENIAT, portales OGA o ERPs **viven cifradas únicamente en el Keychain del sistema operativo local** de la agencia (Windows DPAPI / macOS Keychain). Jamás se almacenan en Supabase ni transitan hacia los servidores de TariffOS.
2. **Aislamiento total del LLM (Inyección por alias):** El modelo solo manipula identificadores simbólicos (ej. `vault://sidunea_principal`) y emite instrucciones como `fill_secret(target, "vault://sidunea_principal")`. El ejecutor local inyecta el valor directamente en el campo.
3. **Protección anti-fuga en Computer Use visual:** Antes de enviar cualquier screenshot al modelo de visión, el Companion **enmascara visualmente** regiones con secretos, contraseñas o tokens de sesión.
4. **Modo *Bring Your Own Session* (BYOS):** Para portales con 2FA, CAPTCHA o certificados digitales físicos, el operador inicia sesión manualmente en su ventana y pulsa *Continuar* sin guardar ninguna contraseña en el Vault.
5. **Pausa irreversible obligatoria:** El motor de Computer Use **nunca** ejecuta el clic final de registro fiscal, envío de declaración, pago o correo externo sin aprobación humana explícita.
6. **Auditoría sin secretos:** La bitácora registra únicamente metadatos (`alias`, `dominio/app`, `aprobador`, `timestamp`, `resultado`), nunca el valor de la credencial.

---

## 4. Stack Híbrido de Computer Use (Velocidad, Precisión y Costo)

Para evitar que Computer Use sea lento (2–5 s/clic) o costoso en tokens de visión, el ejecutor opera en **3 capas escalonadas**:

1. **Capa 1 — Determinista / DOM / Accessibility Tree (~80% de flujos web):** Playwright operando por roles y árbol de accesibilidad (milisegundos, costo mínimo, alta confiabilidad).
2. **Capa 2 — Computer Use Visual Nativo (~20% complejo):** Modelo multimodal con Computer Use (Gemini Computer Use / Claude Computer Use / OpenAI CUA) operando por screenshot + coordenadas `(x, y)` cuando la interfaz es un cliente Java/desktop, app Windows legacy (Profit/Saint/Galac) o portal sin DOM útil.
3. **Capa 3 — Rutinas Aprendidas Reutilizables:** Una vez resuelto un flujo repetitivo (ej. descarga de una constancia en SENCAMER), el procedimiento queda guardado y versionado para re-ejecutarse sin exploración visual completa.

---

## 5. Roadmap Propuesto en 5 Fases Incrementales

### Fase 1 — UX/UI Workspace «Nod-Style» y Motor Unificado de Aprobaciones
**Meta:** Preparar la carcasa única del paraguas multi-área sin romper [ThreadSidebar.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/workspace/organisms/ThreadSidebar.tsx) ni [ProcessHubView.tsx](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/components/workspace/organisms/ProcessHubView.tsx).

- **Navegación unificada (`256px` / riel `56px`):** `Chat` · `Procesos` (con filtro `Por aprobar`) · `Vigilancias` · `Memoria` · `Canales y Apps` · `Uso` · `Ajustes`.
- **Modelo `AgentPendingAction` (Prisma + RLS):** Cola auditable de acciones propuestas (`seal_dossier`, `request_client_info`, `recalculate_bcv`, `save_memory_note`, `external_dispatch`, `computer_use_checkpoint`).
- **UI `ActionApprovalCard.tsx` (`<= 160` LOC):** Tarjeta inline 1-clic en el hilo y en la bandeja `Por aprobar` con vista previa exacta del borrador/payload y botones **Aprobar / Editar / Descartar**.
- **Contrato JSON canónico de expediente aprobado:** Payload versionado y firmado que integra Clasificación + Valoración + Permisos OGA + Datos de Factura/BL, listo para exportarse a PDF/XML/Webhook o despacharse a Computer Use.

### Fase 2 — Vigilancias Autónomas (*Scheduled*) y Briefing Matutino (`Inngest v4`)
**Meta:** Que TariffOS vigile proactivamente la operación diaria reutilizando [bcv-sync.ts](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/lib/inngest/bcv-sync.ts) y [functions.ts](file:///Users/afernandez/projects/tariffos-v3/apps/web/src/lib/inngest/functions.ts).

- **Modelos Prisma + RLS:** `AgentWatcher` (`bcv_delta` | `regulatory_sku_watch` | `exemption_expiry` | `morning_brief`, cron, `baselineSnapshotJson`) y `AgentWatcherRun` (*append-only*).
- **3 vigilancias iniciales activables en 1 clic:**
  1. **Monitor BCV sobre lotes abiertos:** Calcula impacto en VES y propone recálculo 1-clic.
  2. **Vigía de Exoneraciones (`Decreto 5.197`) y Arancel sobre SKUs:** Alerta vencimientos (30/15/7 días) y cambios normativos publicados en `LegalKnowledgeParent`.
  3. **Briefing Matutino (07:30 VET):** Resumen accionable de procesos bloqueados, pendientes de firma y variación cambiaria.
- **UI:** `ScheduledWatchersView.tsx` + `WatcherCard.tsx` (toggle `Recurrente`, próxima ejecución, snapshot baseline, `Preguntar a TariffOS`).

### Fase 3 — Memoria Operativa Visible + Expansión Multi-Área de Skills
**Meta:** Consolidar el efecto plataforma (*«Every note, visible»*) y encender las siguientes áreas del paraguas.

- **Modelo `AgentMemoryNote` (Prisma + RLS):** Complementa `ProductMaster`, `CustomClassificationRule` y `Client` con notas editables por categoría (`classification_precedent`, `valuation_preference`, `oga_note`, `tone_style`), trazabilidad a `sourceSessionId` y *chip* visible en cada turno de `Eve` indicando qué notas se aplicaron.
- **UI `MemoryHubView.tsx`:** Unifica `Catálogo SKU` | `Notas por Cliente` | `Reglas de Agencia`.
- **Nuevas áreas del paraguas (Skills + Motores Deterministas):**
  - **Valoración Aduanera OMC (Métodos 1→6)** con prorrateo multi-ítem por peso/valor y ajustes art. 8.
  - **Auditoría Documental Pre-Despacho** (cruce Factura vs. Packing List vs. BL/AWB).

### Fase 4 — Canales Externos e Ingesta Sin Fricción
**Meta:** Capturar trabajo donde realmente llega en la operación diaria.

- **Email Inbox dedicado:** Dirección por agencia (`facturas+<slug>@...`) → descarga adjuntos a `batch-invoices` → crea proceso en `ProcessHubView` → deja borrador de respuesta al cliente en `Por aprobar`.
- **WhatsApp Business / Telegram:** Recepción de fotos de mercancía/facturas y notificaciones de aprobación 1-clic para el `REVIEWER`.
- **Apps y Webhooks (Google Drive + n8n):** Reutilizar el modelo `Webhook` existente en [schema.prisma](file:///Users/afernandez/projects/tariffos-v3/packages/database/prisma/schema.prisma) para disparar flujos n8n/ERP tras aprobación.

### Fase 5 — Computer Use + Vault Zero-Trust (Despliegue en 2 Etapas)
**Meta:** Controlar portales y apps externas minimizando fricción de soporte y maximizando confianza.

- **Etapa 5A — Cloud Sandbox (portales públicos) + Extensión Chrome / BYOS:**
  - `LiveComputerView.tsx` dentro de `WorkspaceCanvasPane` con stream interactivo, bitácora de clics y botones `Tomar control`, `Aprobar paso` y `Detener`.
  - Extensión de Chrome ligera para pre-llenar portales web donde el operador ya tiene su sesión abierta (SIDUNEA Web, SENCAMER, SACS) sin guardar contraseñas.
- **Etapa 5B — TariffOS Companion Local (Tray App con Tauri + OS Keychain Vault + Computer Use Desktop):**
  - Emparejado al SaaS por WebSocket saliente con tokens rotativos de corta duración.
  - Vault local cifrado en Keychain del SO + inyección por alias `vault://...` + redactor visual anti-fuga.
  - Control de aplicaciones Windows/Mac sin API (clientes desktop/Java de SIDUNEA, Profit/Saint/Galac, carpetas compartidas en red) bajo pausa obligatoria antes de envío final.

---

## 6. Riesgos, Unit Economics y Guardrails de Ingeniería

| Riesgo | Mitigación en el Diseño |
| :--- | :--- |
| **Costo de Computer Use visual** (~USD \$0.05–\$0.25 por corrida con visión) | Stack híbrido (DOM primero, visión solo cuando hace falta), `maxSteps` por tarea, compresión de capturas y cuotas dedicadas en `UsageRecord` / `BillingPeriod` (add-on en planes Agencia/Enterprise). |
| **Fricción de soporte Windows en agencias** (antivirus, falta de admin, DPI) | No exigir app local para usar TariffOS: 5A (Cloud + Extensión Chrome) cubre portales web con fricción mínima; 5B (Companion firmado con *code signing*) se activa solo para clientes que requieran Vault local o apps legacy. |
| **Responsabilidad legal/fiscal en portales aduanales** | Regla dura de diseño: el agente pre-llena borradores y resalta campos, pero **jamás** ejecuta el clic final de declaración fiscal ni pago sin confirmación humana explícita. |
| **Dilución por abarcar demasiadas áreas a la vez** | Construir primero la carcasa común (Fases 1–3) y activar nuevas áreas de a una, exigiendo rigor determinista y golden sets por área. |
| **Calidad, seguridad DB y arquitectura (`AGENTS.md`)** | TDD estricto (`Vitest`), Atomic Design `<= 200` LOC en `apps/web`, puertos hexagonales en `packages/agent`, 100% RLS deny-by-default en toda tabla nueva (`pnpm check:db` + Supabase `get_advisors`), y cobertura Playwright E2E con `0 console.error` y `0 pageerror`. |

---

## 7. Secuencia Sugerida Frente al Backlog Actual

Según [PENDING_BACKLOG.md](file:///Users/afernandez/projects/tariffos-v3/docs/PENDING_BACKLOG.md), conviene respetar este orden:
1. Cerrar los pendientes operativos de salida a producción (`P0-1`, `P0-2`, `P0-3`).
2. Ejecutar **Fase 1 + Fase 2** (navegación estilo Nod + `ActionApprovalCard` + primeras vigilancias BCV/Briefing sobre `Inngest v4`), logrando el cambio de experiencia con riesgo técnico bajo.
3. Avanzar con **Fase 3** (Memoria visible + Valoración OMC / Auditoría Documental) y **Fase 4** (WhatsApp/Email) según feedback de los primeros clientes piloto.
4. Habilitar **Fase 5A → 5B** (Computer Use + Vault Zero-Trust) como diferenciador premium para agencias que necesiten eliminar el doble tipeo en SIDUNEA y sistemas internos.
