# SeñaLink

**Aprende y transcribe el alfabeto manual ASL 100 % en tu navegador, sin subir video ni imágenes.**

[![CI](https://github.com/Diegood16/senas-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Diegood16/senas-app/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/Licencia-MIT-D7F25C.svg)](./LICENSE)
[![Demo en vivo](https://img.shields.io/badge/Demo-senas--app--mauve.vercel.app-17211E.svg)](https://senas-app-mauve.vercel.app)

---

## Capturas

| Diccionario (modo oscuro) | Academia (escenario 16:10) | Transcriptor (pizarra y guía) |
| :---: | :---: | :---: |
| ![Diccionario de SeñaLink](docs/capturas-fase4/diccionario-1280-dark.png) | ![Academia de SeñaLink](docs/capturas-fase4/academia-1280-dark.png) | ![Transcriptor de SeñaLink](docs/capturas-fase4/transcriptor-1280-dark.png) |

> **Demo en video / GIF**: para grabar un GIF corto de 15–20 s siguiendo el flujo real de la app (Diccionario → Academia con calibración → Transcriptor), consulta el guion paso a paso en [docs/portafolio/guion-demo.md](./docs/portafolio/guion-demo.md).

---

## Qué es y para quién (y qué no es)

**SeñaLink** nace con un propósito de **inclusión educativa y comunicativa**: acercar la dactilología (alfabeto manual **ASL**, *American Sign Language*) como puente práctico entre personas oyentes y personas Sordas o con hipoacusia.

Está pensada especialmente para:
- **Personas Sordas o con hipoacusia** y su entorno cercano, como apoyo visual y puente rápido de deletreo a texto y voz.
- **Personas que quieren empezar a aprender lengua de señas** y necesitan practicar el alfabeto manual con retroalimentación visual inmediata.
- **Docentes en el aula**, como herramienta accesible para practicar señas básicas y facilitar la comunicación inicial con estudiantes Sordos o con hipoacusia sin instalar software ni subir video a internet.

**Qué NO es:**
- No es un curso completo de lengua de señas ni sustituye la enseñanza guiada por personas Sordas o intérpretes certificados.
- No es un traductor de lengua de señas completa (solo cubre el alfabeto manual ASL; **no** incluye LSCh en esta versión).
- No garantiza porcentajes de precisión comercial: sus reglas geométricas aún no cuentan con una precisión medida en pruebas con personas reales.

---

## Funcionalidades por sección

1. **Diccionario** (`26 letras ASL`): rejilla de 6 columnas en escritorio, filtros por categoría (*Todas*, *Vocales*, *Consonantes*), búsqueda rápida y panel de detalle con ilustración, descripción, bloque *«Evita este error»*, tabla anatómica de dedos y botón para practicar la letra directamente en Academia. Las letras dinámicas (`J`, `Z`) muestran su trayecto animado en SVG sobre la postura inicial con alternativa estática bajo `prefers-reduced-motion` y botón *«Reproducir de nuevo»*.
2. **Academia**: práctica guiada con escenario de cámara `16:10`, silueta de referencia, anillo de progreso (`role="progressbar"`), métricas (*Puntos*, *Racha*, *Mejor racha*, *Dominadas n/21*), pistas colapsables y selector de las 21 letras estáticas reconocibles.
3. **Transcriptor**: deletreo continuo a texto y síntesis de voz (Web Speech API) con pizarra editable, controles de ritmo (*Ágil 0,5 s*, *Normal 0,7 s*, *Pausado 1,1 s*), repetición de letra, acciones (*Escuchar*, *Copiar*, *Espacio*, *Borrar*, *Limpiar*) y tira de referencia rápida navegable por teclado.
4. **Calibración de palma por mano**: escaneo breve de palma abierta que mide proporciones relativas de la mano derecha o izquierda por separado durante la sesión, sin pedir letras previas.

---

## Privacidad local por diseño

- **El video nunca sale de tu navegador**: la cámara solo se enciende al pulsar *«Activar cámara»* y el stream se detiene al salir de la sección o detener manualmente.
- **Qué se descarga**: la primera vez que activas la cámara, el navegador descarga desde el mismo dominio los binarios WebAssembly (`public/mediapipe/wasm/`) y el modelo (`public/mediapipe/hand_landmarker.task`). Al navegar por el Diccionario hay **0 peticiones** a MediaPipe, `.wasm`, `.task` o `vision_bundle`.
- **Qué nunca se envía**: no se suben fotogramas, video, audio, landmarks ni telemetría a servidores externos, ni se cargan fuentes o scripts desde CDN.

---

## Arquitectura

```mermaid
flowchart LR
  Cam["Cámara (getUserMedia)"] --> MP["MediaPipe Hand Landmarker (WASM local)"]
  MP --> Norm["Normalizador de landmarks (3D + relación de aspecto)"]
  Norm --> Cal["Calibración por mano (palma abierta)"]
  Norm --> Clf["Clasificador geométrico (21 letras estáticas)"]
  Cal --> Clf
  Clf --> Eng["Motores de sostenimiento y transcripción"]
  Eng --> UI["Interfaz React (Academia / Transcriptor)"]
```

### Estructura principal (`src/`)

```text
src/
├── components/         # Header, Footer, CameraStage, SettingsDialog, HelpDialog, SignIllustration
├── data/               # Catálogo de 26 letras ASL (alphabetData.ts)
├── features/
│   ├── dictionary/     # DictionaryView (catálogo, filtros, búsqueda, detalle)
│   ├── academy/        # AcademyView (práctica, métricas, progreso)
│   └── transcriber/    # TranscriberView (pizarra, TTS, tira de referencia)
├── hooks/              # useCamera, useHandLandmarker, useSettings, useReducedMotion
├── lib/
│   ├── accessibility/  # Haptics y TextToSpeechHelper
│   └── classifier/     # landmarkNormalizer, calibration, gestureClassifier, poseHoldEngine,
│                       # debounceEngine, liveTranscriptionEngine, recognitionSamples
├── styles/             # tokens.css (única fuente de color RGB) e index.css
└── types/              # Contratos TypeScript estrictos
```

---

## Decisiones técnicas clave

- **Clasificación geométrica en vez de píxeles**: se evalúan ángulos articulares y distancias normalizadas por tamaño de palma sobre los 21 landmarks 3D, reduciendo sensibilidad a tono de piel, fondo e iluminación.
- **Calibración por mano dominante**: cada mano (derecha/izquierda) guarda su propia referencia de proporciones y espejo en memoria de sesión.
- **Rechazo de posturas ambiguas**: si una postura está entre varias letras o el seguimiento es inestable, el sistema la rechaza en lugar de forzar una coincidencia con la letra objetivo.
- **Alojamiento local de MediaPipe**: los archivos `.wasm`, wrappers `.js` y `hand_landmarker.task` viven en `public/mediapipe/` y `npm run build` verifica automáticamente sus hashes SHA-256 contra `node_modules/@mediapipe/tasks-vision/wasm/` para evitar desincronizaciones.
- **Carga diferida y code splitting**: cada vista usa `React.lazy` con skeleton de altura fija (`CLS: 0`) y `@mediapipe/tasks-vision` se importa dinámicamente solo al activar la cámara.

---

## Limitaciones honestas

- **Alcance**: alfabeto manual **ASL** (no LSCh). De las 26 letras del catálogo, **21 son reconocibles** con cámara; `J`, `K`, `Q`, `X` y `Z` son solo consulta visual (`J` y `Z` requieren trayectoria en movimiento).
- **Precisión no medida con personas reales**: las pruebas automatizadas validan la geometría con fixtures sintéticos (`57` casos en Vitest), pero no existe todavía una evaluación estadística con usuarios reales. Para recoger muestras locales de coordenadas (sin video ni fotos y sin enviarlas a ningún servidor), existe el modo oculto `?investigacion=1`.

---

## Accesibilidad (WCAG 2.2 AA)

- **Auditoría automatizada (`axe`)**: `0` violaciones críticas o serias y `0` fallos de `color-contrast` en las tres vistas, en tema oscuro y claro, y en estados de error de cámara (`NotAllowedError`, `NotFoundError`).
- **Teclado y foco**: skip-link, navegación por flechas entre pestañas, foco visible solo con `:focus-visible`, diálogo de Ajustes con trampa de foco y cierre con `Escape` devolviendo el foco al botón disparador.
- **Lectores de pantalla y movimiento reducido**: regiones `aria-live` para eventos relevantes (sin anunciar cada fotograma), `role="progressbar"` en anillos/barras, descripción accesible del movimiento en `J` y `Z`, y respeto estricto de `prefers-reduced-motion`.
- **Contrastes y reflujo**: pares verificados matemáticamente (>= 4.5:1 en texto, >= 3:1 en controles) en ambos temas, objetivos táctiles >= 44 px y reflujo sin desplazamiento horizontal a `320 px`.

---

## Cómo ejecutarlo localmente

### Requisitos
- **Node.js 20+** y `npm`.
- Navegador moderno con soporte WebAssembly y WebGL (con respaldo automático a CPU).
- La cámara requiere **HTTPS** o **`http://localhost`**.

### Comandos

```bash
npm install
npm run dev          # Servidor local en http://localhost:3000
npm test             # Pruebas unitarias, candado de tokens y hashes WASM (Vitest)
npm run typecheck    # Verificación estricta de TypeScript
npm run lint         # ESLint
npm run format:check # Prettier
npm run build        # Verifica hashes MediaPipe + compila producción en dist/
npm run check:bundle # Valida presupuesto del bundle inicial (JS <= 75 kB, CSS <= 12 kB gzip)
npm run test:e2e     # Pruebas Playwright con cámara falsa y axe
```

---

## Rendimiento medido

Resultados reales medidos con Lighthouse sobre el build de producción (`npm run build && npm run preview` en `http://localhost:4173`; informe completo y comandos reproducibles en [docs/rendimiento.md](./docs/rendimiento.md)):

| Perfil | Performance | Accessibility | FCP | LCP | TBT | CLS |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Móvil (local build prod)** | **99** | **100** | 0.8 s | 2.1 s | 0 ms | 0 |
| **Escritorio (local build prod)** | **100** | **100** | 0.3 s | 0.4 s | 0 ms | 0 |

- Chunk JS inicial (`dist/assets/index-*.js`): `175.15 kB` raw / `55.04 kB` gzip (`-35.7 %` frente a la línea base de `85.63 kB` gzip).
- Para repetir la medición con Lighthouse en local:

```bash
npm run build
npm run preview -- --port 4173 --strictPort
# En otra terminal:
npx --yes lighthouse http://localhost:4173 --output=json --output-path=./lh-mobile.json
npx --yes lighthouse http://localhost:4173 --preset=desktop --output=json --output-path=./lh-desktop.json
```

---

## Atribuciones y licencias

- Código del proyecto: [MIT License](./LICENSE).
- Dependencias y recursos de terceros (MediaPipe Apache 2.0, fuentes Bricolage Grotesque y Figtree OFL 1.1, Lucide ISC): ver [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- **Ilustraciones ASL (`public/signs/*.svg`)**: **[PENDIENTE]** — su origen y licencia exacta no constan en los metadatos internos de los SVG y deben confirmarse por el autor del repositorio antes de redistribución comercial.

---

## Hoja de ruta

- Validación y diseño de **LSCh** (Lengua de Señas Chilena) en colaboración con personas Sordas e intérpretes, sin mezclar alfabetos.
- Recopilación y análisis de precisión real con personas voluntarias mediante `?investigacion=1`.
- Soporte de reconocimiento dinámico para letras con trayectoria (`J`, `Z`) y mejora en letras con oclusión (`K`, `Q`, `X`).
- Soporte offline opcional (Service Worker / PWA versionado tras validación).
