# Avisos y licencias de terceros — SeñaLink

Este proyecto utiliza software, modelos y recursos de terceros bajo sus respectivas licencias.

## 1. Visión por computadora y modelo local

- **MediaPipe Tasks Vision (`@mediapipe/tasks-vision`)** y modelo **`hand_landmarker.task`**
  - Autor: Google LLC
  - Licencia: **Apache License 2.0**
  - Origen: https://github.com/google-ai-edge/mediapipe
  - Uso en SeñaLink: binarios WebAssembly (`public/mediapipe/wasm/`) y modelo (`public/mediapipe/hand_landmarker.task`) servidos localmente para inferencia 100 % en el navegador.

## 2. Tipografías alojadas localmente

- **Bricolage Grotesque** (vía `@fontsource/bricolage-grotesque`)
  - Diseñador: Mathieu Triay
  - Licencia: **SIL Open Font License 1.1 (OFL-1.1)**
- **Figtree** (vía `@fontsource/figtree`)
  - Diseñador: Erik Kennedy
  - Licencia: **SIL Open Font License 1.1 (OFL-1.1)**

## 3. Librerías de interfaz y herramientas

- **React / React DOM**: MIT License (Meta Platforms, Inc.)
- **Vite**: MIT License (Evan You y colaboradores)
- **Tailwind CSS**: MIT License (Tailwind Labs, Inc.)
- **lucide-react**: ISC License (Lucide Contributors)
- **canvas-confetti**: ISC License (Kiril Vatev)

## 4. Ilustraciones del alfabeto manual (`public/signs/*.svg`)

- **Estado**: **[PENDIENTE DE VERIFICACIÓN POR EL AUTOR]**
- Los archivos vectoriales base en `public/signs/` solo contienen `<title>ASL letter</title>` y no incluyen metadatos embebidos de autoría ni licencia. Antes de publicar comercialmente o redistribuir de forma amplia, confirmar su fuente exacta (por ejemplo, dominio público / CC0 / Wikimedia Commons) y registrar aquí la atribución correspondiente.
- Las trayectorias superpuestas para `J` y `Z` en `src/components/SignIllustration.tsx` reutilizan las ilustraciones de partida (`i.svg` y `d.svg`) con flechas SVG propias del proyecto bajo licencia MIT.
