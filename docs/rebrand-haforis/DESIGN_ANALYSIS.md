# Análisis Visual y Decisiones de Diseño

## 1. Evaluaciones en Stitch y por qué se conservaron las bases actuales
- **Propuesta 1 (Editorial / Console en Stitch):** Se descartó por sentirse como un «periódico» (exceso de líneas `1px` y densidad de texto).
- **Propuesta 2 (Frosted `#F6F9FF` en Stitch):** Mejor atmósfera aireada, pero omitía secciones reales del producto (`LandingShowcaseCarousel`, `LandingWorkflowSection`, `LandingLeadCaptureSection`, `LandingFaqFooter`) e inventaba métricas/precios.
- **Propuesta 3 (Stitch con nuestra paleta `tokens.css`):** Confirmó que la paleta propia (`#E5E8EC` / `#FFFFFF` / `#0F172A` / `#2563EB`) ofrece mejor sobriedad y contraste que `#F6F9FF`. Se tomó únicamente la idea de los pilares verticales frosted para experimentar en la landing.

## 2. Iteraciones de animación evaluadas en `LandingLoopHero`
| Variante probada | Resultado | Motivo |
| --- | --- | --- |
| `Infinito + Lupa` (barras oscuras + lupa) | Descartada | Rompía la limpieza frosted del trazo. |
| `Lupa y documentos` / `Contenedores` | Descartadas | Ilustrativas/clichés para el Hero. |
| `Búsqueda SA` (arcos + píldoras 10D) | Descartada | Recargaba el bucle sin aportar claridad. |
| `Portal |–|` (ondas entrando a pilares) | Descartada | Trazos finos (`12px`) con poca presencia frente al original de `36px`. |
| `Grafo neural RGI` | **Movida a `#como-funciona`** | No tenía el peso escultórico del Hero, pero sí explica muy bien el razonamiento agéntico RGI 1–6. |
| `H ∞ S` + **Lupi** recorriendo el bucle | **Aprobada en Hero** | Conserva la presencia monumental (`285px` + `36px`) sin letras heredadas de `TariffOS` e integra a Lupi de forma orgánica. |

## 3. Estándares aplicados (`frontend-design`, `web-design-guidelines`, `modern-web-guidance`)
- **i18n:** `translate="no"` en `BrandMark` y `BrandWordmark` para proteger el nombre **Haforis** frente a traductores automáticos.
- **Accesibilidad en SVG y controles:** Nodos del bucle/grafo con `role="button"`, `tabIndex={0}` y soporte `Enter`/`Space`; botones de **Pausar / Reanudar** explícitos en `LandingLoopHero` y `LandingWorkflowSection` sin `aria-pressed` redundante (WCAG 2.2.2).
- **Motion y CSS:** Respeto a `prefers-reduced-motion`, `transform-box: fill-box` / `transform-origin: center` en SVG, y eliminación de `transition-all` en favor de `transition-colors` / `transition-transform`.
- **Endurecimiento del harness (`scripts/check.mjs`):** `pnpm check:quick` ahora ejecuta `vitest related --run --passWithNoTests` sobre archivos modificados en `apps/web/src/`, evitando que un cambio en un átomo compartido (como `BrandMark.tsx`) rompa tests dependientes (`ThreadSidebar.test.tsx`) sin detectarse en modo rápido.
