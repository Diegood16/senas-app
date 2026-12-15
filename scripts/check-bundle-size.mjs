import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST_DIR = path.join(process.cwd(), 'dist');
const INDEX_HTML_PATH = path.join(DIST_DIR, 'index.html');

// Presupuesto inicial del bundle (solo entry JS/CSS cargados en el primer pantallazo,
// excluyendo chunks diferidos por sección y vision_bundle bajo demanda).
const MAX_ENTRY_JS_GZIP_KB = 75;
const MAX_ENTRY_CSS_GZIP_KB = 12;

function fail(message) {
  console.error(`[check-bundle-size] ERROR: ${message}`);
  process.exit(1);
}

if (!fs.existsSync(INDEX_HTML_PATH)) {
  fail('No existe dist/index.html. Ejecuta primero "npm run build".');
}

const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
const scriptMatches = [...html.matchAll(/<script[^>]+src="\/?(assets\/[^"]+\.js)"/g)].map(
  m => m[1]
);
const cssMatches = [
  ...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="\/?(assets\/[^"]+\.css)"/g),
].map(m => m[1]);

if (scriptMatches.length === 0 || cssMatches.length === 0) {
  fail('No se encontraron los assets iniciales de entrada en dist/index.html.');
}

let entryJsGzipBytes = 0;
let entryCssGzipBytes = 0;

for (const relPath of scriptMatches) {
  const fullPath = path.join(DIST_DIR, relPath);
  const raw = fs.readFileSync(fullPath);
  const gz = gzipSync(raw);
  entryJsGzipBytes += gz.byteLength;
  console.log(
    `[check-bundle-size] JS inicial ${relPath}: ${(raw.byteLength / 1024).toFixed(2)} kB raw | ${(gz.byteLength / 1024).toFixed(2)} kB gzip`
  );
}

for (const relPath of cssMatches) {
  const fullPath = path.join(DIST_DIR, relPath);
  const raw = fs.readFileSync(fullPath);
  const gz = gzipSync(raw);
  entryCssGzipBytes += gz.byteLength;
  console.log(
    `[check-bundle-size] CSS inicial ${relPath}: ${(raw.byteLength / 1024).toFixed(2)} kB raw | ${(gz.byteLength / 1024).toFixed(2)} kB gzip`
  );
}

const jsGzipKb = entryJsGzipBytes / 1024;
const cssGzipKb = entryCssGzipBytes / 1024;

if (jsGzipKb > MAX_ENTRY_JS_GZIP_KB) {
  fail(
    `JS inicial (${jsGzipKb.toFixed(2)} kB gzip) supera el límite de ${MAX_ENTRY_JS_GZIP_KB} kB gzip.`
  );
}

if (cssGzipKb > MAX_ENTRY_CSS_GZIP_KB) {
  fail(
    `CSS inicial (${cssGzipKb.toFixed(2)} kB gzip) supera el límite de ${MAX_ENTRY_CSS_GZIP_KB} kB gzip.`
  );
}

console.log(
  `[check-bundle-size] OK: JS inicial ${jsGzipKb.toFixed(2)} kB <= ${MAX_ENTRY_JS_GZIP_KB} kB gzip; CSS inicial ${cssGzipKb.toFixed(2)} kB <= ${MAX_ENTRY_CSS_GZIP_KB} kB gzip.`
);
