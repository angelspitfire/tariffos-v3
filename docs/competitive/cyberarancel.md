# Análisis de Competidor: CyberArancel (`cyberarancel.net.ve`)

**Fecha:** 3 de diciembre de 2026  
**URL analizada:** `https://cyberarancel.net.ve`  
**Alcance:** Análisis de superficie pública, posicionamiento, UX/UI, stack técnico, embudo comercial y brechas explotables frente a **Haforis / TariffOS v3**.

---

## 1. Resumen Ejecutivo

**CyberArancel** (`cyberarancel.net.ve`) es una aplicación web privada de **consulta arancelaria en Venezuela**, completamente **cerrada tras un muro de inicio de sesión** (*login-gated*). No dispone de sitio web comercial público, página de precios, descripción de módulos ni contenido indexable para SEO: cualquier ruta (`/planes`, `/precios`, `/nosotros`, `/servicios`, `/contacto`, `/faq`, `/home`) sirve el mismo *Single Page Application* (SPA) de autenticación.

---

## 2. Superficie Pública Observable

| Dimensión | Hallazgo observado |
| :--- | :--- |
| **Título / Tagline** | Título: `"CyberArancel - Venezuela"`. Tagline en logotipo: `"CyberArancel — Tu Herramienta de Consulta Arancelaria."` |
| **Propuesta de valor pública** | No existe *hero*, subtítulo comercial, casos de uso ni diferenciadores visibles antes de autenticarse. |
| **Público objetivo** | Agentes aduanales, importadores y exportadores en Venezuela (reforzado visualmente por `/images/img/background.png`, que muestra un puerto de contenedores con bandera venezolana). |
| **Vistas públicas (SPA)** | 3 formularios cliente alternados vía `#!`:<br>1. **Iniciar sesión:** `Correo electrónico`, `Contraseña`, `INGRESAR`, `¿Olvidó su contraseña?`, `¿No tiene cuenta? Regístrese`.<br>2. **Registro:** `Nombre`, `Apellido`, `Correo electrónico`, `Contraseña`, `Confirmar contraseña`, `REGISTRARSE` (sin campo de empresa/RIF, rol ni selector de plan).<br>3. **Recuperar contraseña:** `Correo electrónico`, `ENVIAR ENLACE`. |
| **Precios / Demo / Contacto** | **No visibles.** Sin tabla de planes, prueba gratuita declarada, botón de demo, WhatsApp, teléfono, correo de soporte, razón social/RIF, ni términos legales en el pie de página. |
| **SEO / Descubribilidad** | Prácticamente nulos en el dominio: solo `<meta charset="UTF-8">` y `<meta name="viewport">`, sin meta description, Open Graph ni páginas públicas. `robots.txt` permite rastreo (`User-agent: *\nDisallow:`), pero todas las rutas devuelven el shell de login. |

---

## 3. Stack Técnico y Diseño UX/UI

- **Empaquetado y UI:** Vite (`/build/assets/app-*.js`, `/build/assets/app-*.css`) sobre **Materialize CSS** (estética Material Design clásica con `.valign-wrapper`, `.card`, `.input-field`, `.waves-effect`, enlaces `#!` y Google Material Icons).
- **Layout interno inferido (desde CSS embebido):** Referencias a `.sidenav` (barra lateral de `300px` en escritorio, colapsable por debajo de `992px`) y `table.responsive-table`, lo que apunta a un dashboard tradicional de barra lateral + tablas de consulta arancelaria.
- **Evaluación UX:** Funcional pero visualmente anticuado y con alta fricción de entrada (exige crear cuenta a ciegas antes de ver una sola captura, precio o ejemplo de resultado).

---

## 4. Comparativa: CyberArancel vs. Haforis / TariffOS v3

| Dimensión | CyberArancel (`cyberarancel.net.ve`) | Haforis / TariffOS v3 | Ventaja |
| :--- | :--- | :--- | :--- |
| **Categoría de producto** | Herramienta de consulta arancelaria (tablas / búsqueda) | **Estación operativa de clasificación RGI 1–6 + liquidación tributaria** | **Haforis** |
| **Motor de clasificación** | Búsqueda/consulta manual por el usuario *(inferido)* | **Híbrido IA + `pgvector` + RGI 1–6 + validación dígito a dígito** (`NationalTariff` Decreto 4.944) | **Haforis** |
| **Cálculo de impuestos / CIF** | No expuesto públicamente | **Motor determinista en TypeScript puro** (`duty-engine.ts`: CIF, Incoterms, Ad Valorem, IVA, tasas, exoneraciones) | **Haforis** |
| **Procesamiento masivo** | Orientado a consulta en tabla web *(inferido de `responsive-table`)* | **Lotes Excel/CSV** con procesamiento durable (Inngest), triage por confianza y `BatchManifestView` | **Haforis** |
| **Embudo público / PLG** | Nulo (100% *login-gated* sin precios ni demo) | **Landing pública, recomendador de planes, onboarding guiado** (y roadmap de `/scanner` + `/pulso` públicos) | **Haforis** |
| **Diseño UI/UX** | Materialize CSS clásico (Material Design 1) | **Next.js 16 + Tailwind v4 + `assistant-ui`** (Chat + Canvas contextual + HITL 1-clic) | **Haforis** |

---

## 5. Lectura Estratégica y Brechas Explotables

1. **Cero educación al comprador:** Un importador o director de agencia que llega a `cyberarancel.net.ve` no sabe qué incluye, cuánto cuesta ni si cubre el Decreto 4.944 o regímenes legales vigentes. Haforis gana de inmediato con transparencia de producto, planes claros y evidencia verificable.
2. **Consulta pasiva vs. Trabajo operativo:** Los buscadores arancelarios tradicionales obligan al analista a leer notas de capítulo manualmente y calcular tributos en Excel aparte. Haforis entrega clasificación sustentada RGI 1–6, detección HITL de atributos faltantes, liquidación CIF y dictamen PDF auditable en un solo flujo.
3. **Captación orgánica abierta:** Mientras CyberArancel permanece invisible para buscadores detrás del login, la estrategia de herramientas públicas sin registro (`/scanner`, `/pulso`) posiciona a Haforis para capturar tráfico orgánico en Venezuela y LATAM.

---

## 6. Alcance Pendiente (Requiere Sesión Autenticada)

Los módulos internos, cobertura exacta de decretos, velocidad de búsqueda y posibles planes de suscripción dentro de la app no pudieron inspeccionarse porque el sitio exige autenticación. Si se dispone de una cuenta de prueba, este documento debe ampliarse con la revisión del dashboard interno.
