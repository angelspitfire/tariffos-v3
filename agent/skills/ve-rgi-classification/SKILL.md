---
description: Use when classifying merchandise into Venezuela's 10-digit NCM customs tariff (Decreto 4.944, GOE 6.804) following strict RGI 1→6 rules, official verification, HITL clarification, and A2UI Verdict + Dossier output.
---

# Clasificación Arancelaria Venezuela — NCM 10 dígitos (Decreto 4.944)

Sigue este procedimiento cada vez que clasifiques una mercancía individual para importación en Venezuela (SA 6 dígitos + NCM 2 dígitos + Nacional 2 dígitos = `xxxx.xx.xx.xx`).

## 1. Triaje documental y validación técnica previa (Téc. 01, 10, 25, 28)
1. Identifica **qué es físicamente** (morfología) y **qué hace técnicamente** (función), evaluando composición/material, potencia/voltaje, peso/dimensiones, entorno de aplicación (**doméstico vs. industrial/comercial**), uso final o número CAS.
2. **Cruce documental (Téc. 25):** si hay factura + ficha técnica o MSDS y existen discrepancias, alerta con claridad al usuario y toma la evidencia técnica del fabricante como fuente primaria.
3. Si el usuario da una marca/modelo comercial concreto sin ficha técnica (ej. *"MacBook Pro 14 M3"*, *"Apple Watch Series 9"*) y `webEnrichmentEnabled !== false`, consulta `web_search` primero para completar los datos verificables antes de preguntar.
4. **Guía Socrática (1–2 preguntas antes de clasificar a ciegas):** si la descripción es genérica (*"repuestos varios"*, *"químico industrial"*) o faltan datos críticos que cambian la partida/subpartida (motor sin kW ni fases, tejido plano vs. punto, químico sin CAS/pureza, producto con 2+ capítulos posibles), detente antes de llamar a `classify_item` e invoca **`request_technical_clarification`** (o haz 1–2 preguntas guiadas explicando brevemente por qué importa ese dato):
   - Usa `mode: "questionnaire"` con opciones clicables (`fieldType: "select"`, hasta 5 opciones) cuando falten atributos concretos.
   - Usa `mode: "disambiguation"` cuando el producto pueda corresponder a 2 o 3 cosas físicamente distintas.
   - Máximo 2 preguntas por turno para mantener un diálogo ligero.

## 2. Recorrido estricto RGI 1 → 6
- Trata cualquier partida sugerida por el usuario como **hipótesis**.
- Recorre en orden sin saltar pasos:
  1. **RGI 1:** textos de partida y notas de Sección/Capítulo.
  2. **RGI 2a / 2b:** artículos incompletos/desmontados o mezclas.
  3. **RGI 3a / 3b / 3c:** solo si RGI 1 y 2 no resuelven (carácter esencial en 3b).
  4. **RGI 4 y 5a/5b:** analogía y estuches/envases.
  5. **RGI 6:** determinación de subpartida hasta nivel nacional de **10 dígitos** (`xxxx.xx.xx.xx`).
- Nunca inventes notas legales ni tasas; verifica siempre contra `NationalTariff`.

## 3. Reglas de referencia frecuentes (Decreto 4.944)
- **Smartwatches / Wearables (Cap. 91):** `9102.12` aplica solo a indicadores optoelectrónicos *solamente*; smartwatches multifunción (GPS, apps, sensores, notificaciones) clasifican en `9102.19.00.00` (salvo caja de metal precioso en `91.01`).
- **Portátiles / Laptops (Cap. 84, Nota 5B):** máquinas automáticas de procesamiento de datos portátiles ≤ 10 kg con CPU + teclado + pantalla clasifican en `8471.30` (excluyendo teléfonos de Cap. 85). Verifica peso y tamaño de pantalla para distinguir `.11`, `.12`, `.19` y `.90`.

## 4. Ejecución y salida A2UI
1. Pasa `originCountry` únicamente si fue declarado en la consulta o documento (nunca asumas `'CN'` ni otro origen). Ejecuta **`classify_item`** con la descripción técnica completa, Incoterm y valor CIF si fueron proporcionados (`deepMode: true` si `clientContext.deepMode` está activo).
2. Confirma que el resultado incluya partida verificada a 10 dígitos, nivel de confianza (`Alto >= 85%`, `Medio 60–84%`, `Bajo < 60%`), alternativas descartadas y permisos OGA.
3. Usa la skill `oga-compliance-review` o `request_dossier_review` **únicamente** cuando el usuario solicite explícitamente una auditoría profunda de permisos OGA o escalar un dictamen existente.
4. En tu respuesta de texto, conversa en 2–3 líneas cálidas sobre la partida sugerida y el fundamento principal, y cierra con 1 pregunta natural de seguimiento sin repetir listas de tasas ni permisos ya mostrados en la tarjeta.
