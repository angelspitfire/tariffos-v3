# Rebrand a Haforis — Contexto y Decisiones

**Rama local:** `feat/haforis-brand-wordmark` *(sin `push` hasta completar la compra de dominios)*  
**Tablero Trello:** https://trello.com/b/BVlEWSIm/haforis-tariffos-v3-pendientes

## 1. Por qué se cambia `TariffOS`
- `tariffos.com` y `tariffos.app` ya operan comercialmente en el mismo vertical (códigos HS, landed cost y compliance aduanero).
- Mantener `TariffOS` implicaba riesgo directo de confusión de marca, SEO y conflicto marcario.

## 2. Selección de nombre: `Haforis` vs. `Aforis`
- **Semántica:** Evoca **aforo** (inspección, valoración y clasificación aduanera) + **H** de *Harmonized System* (Sistema Armonizado).
- **Disponibilidad web:** Ninguno de los dos presenta competencia SaaS activa en comercio exterior.
- **Factor decisivo:** `aforis.com` está tomado por un especulador pidiendo **$20,000 USD**. Se eligió **Haforis** como marca principal y se definió una estrategia defensiva económica:
  - [x] `haforis.com` — **Comprado** (dominio canónico principal, landing y correos `@haforis.com`).
  - [ ] `haforis.app` — Pendiente de compra (redirección `301` hacia `https://haforis.com` o `https://app.haforis.com`).
  - [ ] `aforis.app` — Pendiente de compra (redirección `301` defensiva hacia `https://haforis.com` para cubrir la "H" muda en búsquedas directas).

## 3. Decisiones de Identidad Visual
1. **Logo oficial (`BrandMark` píldora):** Se evaluó `BrandWordmark` (`|-|aforis`) frente a la píldora oscura con punto blanco + punto azul (`BrandMark`). Se decidió mantener la **píldora** en toda la app (`apps/web/src/components/funnel/atoms/BrandMark.tsx`) por consistencia visual y preferencia del equipo.
2. **Mascota agéntica (`Lupi`):** La píldora del logo ya funciona como visor de dos ojos; se formalizó como **Lupi** (`apps/web/src/components/workspace/atoms/LupiMascot.tsx`) con 3 estados (`idle`, `scanning`, `hitl`) para dar rostro al agente en el workspace sin restar sobriedad B2B a los dictámenes ni al header.
3. **Paleta propia (`tokens.css`):** Se conservó intacta la paleta del proyecto (`#E5E8EC` papel gris frío, `#FFFFFF` paneles, `#0F172A` tinta primaria, `#2563EB` azul eléctrico + soporte `dark` mode) en lugar de adoptar paletas externas de Stitch.
4. **Animaciones de la landing:**
   - **Hero (`LandingLoopHero` + `LandingLoopSvg`):** Mantiene la presencia escultórica de `36px` frosted con **`H ∞ S`** (*Harmonized System*, `285px`) y **Lupi** recorriendo el bucle al frente del cometa azul (cambiando a ojo ámbar + inclinación en `DETECTA VACÍOS TÉCNICOS` y azul cielo en `APLICA MOTOR RGI 1–6`).
   - **Cómo funciona (`LandingWorkflowSection` + `LandingNeuralGraphSvg`):** Incorpora el **Grafo Neural RGI** animado encima de los 3 pasos para explicar visualmente el filtrado de capítulos, aplicación RGI 1–6 y emisión NCM 10 dígitos.

## 4. Documentos de esta carpeta
- [DESIGN_ANALYSIS.md](./DESIGN_ANALYSIS.md) — Análisis visual, experimentos descartados y auditorías aplicadas.
- [PENDING_TASKS.md](./PENDING_TASKS.md) — Backlog consolidado, enlaces a Trello y commits locales.
