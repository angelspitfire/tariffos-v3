# Tareas Pendientes y Estado de la Rama

**Rama:** `feat/haforis-brand-wordmark` (commits locales sin `push`)  
**Tablero Trello:** https://trello.com/b/BVlEWSIm/haforis-tariffos-v3-pendientes

## 1. Checklist de Pendientes

### P0 · Crítico Producción
- **Comprar `haforis.app` y `aforis.app` + redirecciones 301** — https://trello.com/c/wnxcQGpj
  - [x] `haforis.com` comprado
  - [ ] Comprar `haforis.app`
  - [ ] Comprar `aforis.app`
  - [ ] Configurar redirección `301` de `haforis.app` y `aforis.app` hacia `https://haforis.com` (y `app.haforis.com` para la app) + DNS/SPF/DKIM/DMARC.

### P1 · CI/CD & Release
- **Mergear y publicar rama `feat/haforis-brand-wordmark` tras compra de dominios** — https://trello.com/c/RX9DzlDc
  - [ ] Confirmar compra de dominios restantes y ejecutar `pnpm check` antes de mergear/publicar.

### Sugerencias · Producto, UX & Landing
- **Completar rebrand `TariffOS` → `Haforis` fuera de la landing** — https://trello.com/c/fGYsrRlt
  - [ ] Metadata/SEO (`apps/web/src/app/layout.tsx`, `apps/web/src/lib/funnel/country-landings.ts`).
  - [ ] Páginas de acceso y alta (`/login`, `/onboarding`).
  - [ ] Correos transaccionales/soporte y decidir si se renombran o mantienen los paquetes internos `@tariffos/*`.
- **Conectar estados vivos de `LupiMascot` en workspace** — https://trello.com/c/ZmVKHNcd
  - [x] `state="idle"` montado en `WorkspaceEmptyState.tsx`.
  - [ ] Conectar `state="scanning"` durante streaming/razonamiento RGI 1–6.
  - [ ] Conectar `state="hitl"` en tarjetas de confirmación al despachante.
- **Limpieza de archivos y árbol Git** — https://trello.com/c/2DYC1Tfh
  - [ ] Decidir si se elimina `apps/web/src/components/workspace/atoms/BrandWordmark.tsx` (y su test) tras consolidar en `BrandMark.tsx`.
  - [ ] Resolver cambios sin stagear heredados en `agent/instructions.md` y `agent/skills/` (`diagram-design/*`, `feature-flags/SKILL.md`).

## 2. Commits locales en `feat/haforis-brand-wordmark`
- `a9efa52` — `feat(web): add Haforis BrandWordmark and use it in landing shell`
- `a6d7acc` — `feat(web): add size prop to BrandWordmark and use lg in landing header`
- `72d7d38` — `feat(web): update LandingLoopSvg to H-S Harmonized System motif for Haforis`
- `1cf9dfb` — `feat(web): prototype 3 Haforis landing loop concepts with live switcher`
- `6662e99` — `feat(web): add Haforis hybrid infinity + magnifying glass + ink pillars animation`
- `420bc9a` — `feat(web): refine landing loop to 3 pure frosted infinity proposals`
- `b19b073` — `feat(web): add RGI neural graph and Haforis |-| portal prism animations`
- `84148c9` — `feat(web): finalize H-S frosted hero loop and move RGI neural graph to workflow section`
- `0a479c4` — `feat(web): unify landing copy to Haforis and apply accessibility/motion polish`
- `49aeaef` — `feat(web): unify landing and app brand mark to Haforis pill logo`
- `e344292` — `feat(web): add LupiMascot atom with idle/scanning/hitl states and mount in empty state`
- `8145216` — `feat(web): animate Lupi pill visor along the H-S infinity loop`
- `31898cc` — `test(web): expect Haforis brand in ThreadSidebar test`
- `f63ad6a` — `chore(harness): run vitest related on changed apps/web files in check:quick`
