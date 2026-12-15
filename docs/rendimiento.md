# Rendimiento, Accesibilidad y Calidad — Fase 4 (`SeñaLink`)

Este documento registra todas las mediciones **reales y reproducibles** obtenidas sobre la rama `fase4` (comparadas contra la línea base tomada sobre `main` en `7402b51`), las optimizaciones aplicadas, la política de caché y los resultados de accesibilidad y seguridad.

---

## 1. Cómo repetir las mediciones

### Build y verificación de presupuesto de bundle

```bash
npm run build
npm run check:bundle
```

`npm run build` ejecuta previamente `node scripts/verify-mediapipe-assets.mjs` para verificar el tamaño e integridad ZIP de `public/mediapipe/hand_landmarker.task` y los hashes SHA-256 de `public/mediapipe/wasm/*` contra `node_modules/@mediapipe/tasks-vision/wasm/`.

### Lighthouse (móvil y escritorio sobre build local en producción)

En PowerShell (Windows), apuntando `CHROME_PATH` a Chrome o al Chromium instalado por Playwright:

```powershell
$env:CHROME_PATH = "C:\Users\lordc\AppData\Local\ms-playwright\chromium-1259\chrome-win64\chrome.exe"
$prev = Start-Process -FilePath "node" -ArgumentList "./node_modules/vite/bin/vite.js preview --port 4173 --strictPort" -PassThru -WindowStyle Hidden
try {
  Start-Sleep -Seconds 2
  npx --yes lighthouse http://localhost:4173 --output=json --output-path="./lh-mobile.json" --chrome-flags="--headless=new --no-sandbox" --only-categories=performance,accessibility,best-practices,seo
  npx --yes lighthouse http://localhost:4173 --preset=desktop --output=json --output-path="./lh-desktop.json" --chrome-flags="--headless=new --no-sandbox" --only-categories=performance,accessibility,best-practices,seo
} finally {
  Stop-Process -Id $prev.Id -Force -ErrorAction SilentlyContinue
}
```

Para la URL pública desplegada:

```powershell
npx --yes lighthouse https://senas-app-mauve.vercel.app --output=json --output-path="./lh-prod-mobile.json" --chrome-flags="--headless=new --no-sandbox"
npx --yes lighthouse https://senas-app-mauve.vercel.app --preset=desktop --output=json --output-path="./lh-prod-desktop.json" --chrome-flags="--headless=new --no-sandbox"
```

### Pruebas automatizadas y E2E

```bash
npm test
npm run typecheck
npm run lint
npm run format:check
npm run test:e2e
```

---

## 2. Línea base vs. Post-optimización (Lighthouse)

| Entorno / Perfil | Performance | Accessibility | FCP | LCP | TBT | CLS | Notas A11y |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **Línea base local (`main`, móvil)** | 92 | 100 | 0.8 s | 0.8 s | 360 ms | 0.001 | 1 aviso (`label-content-name-mismatch` en `J,K,Q,X,Z`) |
| **Línea base local (`main`, escritorio)** | 100 | 100 | 0.2 s | 0.2 s | 50 ms | 0 | 1 aviso (`label-content-name-mismatch` en `J,K,Q,X,Z`) |
| **Línea base prod Vercel (móvil)** | 98 | 100 | 1.0 s | 1.0 s | 160 ms | 0 | 1 aviso (`label-content-name-mismatch`) |
| **Línea base prod Vercel (escritorio)** | 100 | 100 | 0.3 s | 0.3 s | 0 ms | 0 | 1 aviso (`label-content-name-mismatch`) |
| **Post-optimización local (`fase4`, móvil)** | **99** | **100** | 0.8 s | 2.1 s | **0 ms** | **0** | **0 avisos** (`failedA11y: []`) |
| **Post-optimización local (`fase4`, escritorio)** | **100** | **100** | 0.3 s | 0.4 s | **0 ms** | **0** | **0 avisos** (`failedA11y: []`) |

- **Objetivos cumplidos**: móvil Performance `99 >= 90`; escritorio Performance `100 >= 95`; Accessibility `100` en ambos y `0` avisos informativos tras alinear los nombres accesibles del Diccionario con WCAG 2.5.3.
- **TBT móvil**: bajó de `360 ms` a `0 ms` al diferir `AcademyView`, `TranscriberView`, `CameraStage` y `canvas-confetti` fuera del chunk inicial del Diccionario.
- **CLS**: se mantuvo en `0` tanto en móvil como en escritorio tras dimensionar `SectionSkeleton` (`min-h-[820px]`) y explicitar `width`/`height` en las ilustraciones.

---

## 3. Tamaño del bundle por chunk (antes vs. después)

| Archivo / Chunk | Antes (`main`, raw / gzip) | Después (`fase4`, raw / gzip) | Carga |
| --- | --- | --- | --- |
| `dist/index.html` | 1.22 kB / 0.65 kB | 1.49 kB / 0.74 kB | Inicial (incluye 2 `<link rel="preload">` críticos) |
| `dist/assets/index-*.css` | 33.11 kB / 6.76 kB | **30.25 kB / 6.42 kB** | Inicial |
| `dist/assets/index-*.js` (entry) | 287.52 kB / 85.63 kB | **175.15 kB / 55.04 kB** | Inicial (`-35.7 %` gzip) |
| `dist/assets/DictionaryView-*.js` | Incluido en `index` | 11.31 kB / 3.46 kB | Solo Diccionario |
| `dist/assets/alphabetData-*.js` | Incluido en `index` | 17.72 kB / 4.34 kB | Compartido con catálogo |
| `dist/assets/SignIllustration-*.js` | Incluido en `index` | 2.87 kB / 1.33 kB | Diferido con vistas |
| `dist/assets/AcademyView-*.js` | Incluido en `index` | 28.02 kB / 9.66 kB | Bajo demanda al abrir Academia |
| `dist/assets/TranscriberView-*.js` | Incluido en `index` | 21.69 kB / 6.62 kB | Bajo demanda al abrir Transcriptor |
| `dist/assets/download-*.js` (`CameraStage` + motor) | Incluido en `index` | 34.91 kB / 12.03 kB | Solo al abrir Academia o Transcriptor |
| `dist/assets/vision_bundle-*.js` | 136.22 kB / 40.80 kB | 136.22 kB / 40.80 kB | Solo al pulsar «Activar cámara» |
| Archivos de fuentes en `dist/assets/` | 24 (`vietnamese`, `latin-ext`, `latin`) | **10 (`latin` únicamente)** | `.woff2` priorizados |

**Umbral de presupuesto inicial en CI (`scripts/check-bundle-size.mjs`)**:
- `JS inicial <= 75 kB gzip` (medido actual: `53.75 kB` vía `zlib.gzipSync`; margen de ~21 kB sobre el estado actual que impide volver a empaquetar `@mediapipe/tasks-vision` o vistas completas en la entrada).
- `CSS inicial <= 12 kB gzip` (medido actual: `6.27 kB`; margen suficiente para tokens y utilidades sin disparar estilos sin purgar).

---

## 4. Waterfall de red del Diccionario (`vite preview`, transferencia comprimida)

**Línea base (`main`):**
1. `/` (`662 B`, `8 ms`)
2. `/assets/index-*.css` (`6 779 B`, `7 ms`) y `/assets/index-*.js` (`85 705 B`, `11 ms`)
3. `/signs/a.svg` (`4 187 B`, `3 ms`)
4. Las 5 fuentes `.woff2` iniciaron a los `36-37 ms` tras parsear el CSS.
5. Peticiones a `/mediapipe/`, `.wasm`, `.task` o `vision_bundle`: **0**.

**Post-optimización (`fase4`):**
1. `/` (`753 B`, `16 ms`)
2. En paralelo desde el primer bloque (`16-22 ms`): `/assets/index-*.css` (`6 437 B`), `/assets/bricolage-grotesque-latin-800-*.woff2` (`21 844 B`, `preload`), `/assets/figtree-latin-400-*.woff2` (`11 384 B`, `preload`) y `/assets/index-*.js` (`55 092 B`).
3. Chunks lazy de Diccionario (`6 ms`): `DictionaryView` (`3 480 B`), `SignIllustration` (`1 351 B`), `alphabetData` (`4 360 B`).
4. Resto de pesos tipográficos necesarios (`figtree-latin-500/600`, `bricolage-grotesque-latin-700`) e ilustración inicial `/signs/a.svg` (`4 187 B`).
5. Peticiones a `/mediapipe/`, `.wasm`, `.task` o `vision_bundle`: **0** (verificado en [camera-smoke.spec.ts](file:///c:/Users/lordc/Documents/GitHub/senas-app/e2e/camera-smoke.spec.ts)).

---

## 5. Política de caché en `vercel.json`

- `/assets/(.*)` → `Cache-Control: public, max-age=31536000, immutable`. Es seguro cachear 1 año porque Vite incluye un hash de contenido en cada nombre (`index-<hash>.js/css`, `<fuente>-<hash>.woff2`).
- `/mediapipe/(.*)` → `Cache-Control: public, max-age=3600, must-revalidate` (caché corta con revalidación). **Justificación**: `public/mediapipe/wasm/*` y `public/mediapipe/hand_landmarker.task` no llevan hash ni versión en el nombre de archivo (MediaPipe carga `vision_wasm_internal.wasm` por nombre fijo desde la ruta base de `FilesetResolver`). Una caché inmutable de 1 año dejaría a usuarios recurrentes con un `.wasm` viejo incompatible tras actualizar `@mediapipe/tasks-vision`.
- Se mantienen `Permissions-Policy: camera=(self)` y los `Content-Type` explícitos (`application/wasm` y `application/octet-stream`).

---

## 6. Contrastes AA verificados sobre tokens (`src/styles/tokens.css`)

| Par (`texto / fondo` o `borde / fondo`) | Modo Oscuro | Modo Claro | Criterio WCAG 2.2 AA |
| --- | :---: | :---: | --- |
| `text / bg` | `16.04:1` | `15.26:1` | >= 4.5:1 |
| `text-soft / surface` | `10.83:1` | `11.55:1` | >= 4.5:1 |
| `text-muted / surface` | `7.85:1` | `7.17:1` | >= 4.5:1 |
| `text-muted / bg` | `8.72:1` | `6.52:1` | >= 4.5:1 |
| `on-accent / accent` | `14.60:1` | `14.60:1` | >= 4.5:1 |
| `accent-text / surface` | `13.16:1` | `6.14:1` | >= 4.5:1 |
| `accent-text / bg` | `14.60:1` | `5.59:1` | >= 4.5:1 |
| `danger / danger-surface` | `8.08:1` | `5.82:1` | >= 4.5:1 |
| `danger-text / danger-surface` | `11.70:1` | `11.00:1` | >= 4.5:1 |
| `success / surface` | `8.62:1` | `6.44:1` | >= 4.5:1 |
| `success / success-surface` | `8.13:1` | `5.65:1` | >= 4.5:1 |
| `border-strong / surface` | `3.44:1` | `3.71:1` | >= 3.0:1 (controles) |

---

## 7. Auditoría de dependencias (`npm audit`)

Resultado literal obtenido al ejecutar `npm audit`:
- **Total**: `7 vulnerabilities (4 moderate, 1 high, 2 critical)`.
- **Afectados**: exclusivamente herramientas de desarrollo y pruebas (`@vitest/mocker <= 4.1.11`, `vitest <= 4.1.10`, `tinypool <= 2.1.1`, `esbuild <= 0.24.2`, `vite <= 6.4.3`, `vite-node <= 2.2.0-beta.2`, `semver 6.0.0 - 6.3.1`).
- **Dependencias de producción en el navegador (`react`, `react-dom`, `@mediapipe/tasks-vision`, `lucide-react`, `canvas-confetti`, `@fontsource/*`)**: `0` vulnerabilidades reportadas.
- **Motivo de no aplicar `--force` automáticamente**: `npm audit fix --force` actualiza `vitest` a `5.1.2` y `vite` a `8.4.4` (cambios mayores fuera del alcance de estabilización de esta fase; quedan rastreados junto con `.github/dependabot.yml`).
