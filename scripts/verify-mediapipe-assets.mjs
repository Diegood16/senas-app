import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const PUBLIC_MEDIAPIPE_DIR = path.join(ROOT_DIR, 'public', 'mediapipe');
const PUBLIC_WASM_DIR = path.join(PUBLIC_MEDIAPIPE_DIR, 'wasm');
const NODE_MODULES_WASM_DIR = path.join(
  ROOT_DIR,
  'node_modules',
  '@mediapipe',
  'tasks-vision',
  'wasm'
);

function fail(message) {
  console.error(`[verify-mediapipe-assets] ERROR: ${message}`);
  process.exit(1);
}

function sha256(filePath) {
  const raw = fs.readFileSync(filePath);
  if (filePath.endsWith('.js')) {
    return createHash('sha256').update(raw.toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
  }
  return createHash('sha256').update(raw).digest('hex');
}

const taskPath = path.join(PUBLIC_MEDIAPIPE_DIR, 'hand_landmarker.task');
if (!fs.existsSync(taskPath)) {
  fail(`Falta el modelo local: ${taskPath}`);
}

const taskBytes = fs.readFileSync(taskPath);
if (taskBytes.byteLength < 1_000_000) {
  fail(
    `El archivo hand_landmarker.task es demasiado pequeño (${taskBytes.byteLength} bytes); podría estar truncado.`
  );
}

const headerText = taskBytes.subarray(0, 64).toString('utf8');
if (/<!doctype|<html|version https:\/\/git-lfs/i.test(headerText)) {
  fail(
    'hand_landmarker.task contiene HTML o un puntero de Git LFS en lugar del binario del modelo.'
  );
}

const EXPECTED_TASK_SHA256 =
  'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';

if (!taskBytes.includes(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
  fail('hand_landmarker.task no contiene una cabecera ZIP válida (PK).');
}

const actualTaskSha256 = sha256(taskPath);
if (actualTaskSha256 !== EXPECTED_TASK_SHA256) {
  fail(
    `SHA-256 inesperado en hand_landmarker.task (${actualTaskSha256} !== ${EXPECTED_TASK_SHA256}). Verifica la integridad del modelo antes de actualizar EXPECTED_TASK_SHA256.`
  );
}

if (!fs.existsSync(NODE_MODULES_WASM_DIR)) {
  fail(`No existe el directorio fuente de MediaPipe WASM: ${NODE_MODULES_WASM_DIR}`);
}
if (!fs.existsSync(PUBLIC_WASM_DIR)) {
  fail(`No existe el directorio público de MediaPipe WASM: ${PUBLIC_WASM_DIR}`);
}

const expectedFiles = fs.readdirSync(NODE_MODULES_WASM_DIR).sort();
const publicFiles = fs.readdirSync(PUBLIC_WASM_DIR).sort();

if (JSON.stringify(expectedFiles) !== JSON.stringify(publicFiles)) {
  fail(
    `Los archivos de public/mediapipe/wasm no coinciden con @mediapipe/tasks-vision/wasm.\nEsperados: ${expectedFiles.join(', ')}\nActuales: ${publicFiles.join(', ')}`
  );
}

for (const fileName of expectedFiles) {
  const publicHash = sha256(path.join(PUBLIC_WASM_DIR, fileName));
  const pkgHash = sha256(path.join(NODE_MODULES_WASM_DIR, fileName));
  if (publicHash !== pkgHash) {
    fail(
      `Hash desincronizado en "${fileName}" (${publicHash} !== ${pkgHash}). Copia los archivos desde node_modules/@mediapipe/tasks-vision/wasm/ hacia public/mediapipe/wasm/.`
    );
  }
}

const pkgJsonPath = path.join(
  ROOT_DIR,
  'node_modules',
  '@mediapipe',
  'tasks-vision',
  'package.json'
);
const pkgVersion = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8')).version;
const swPath = path.join(ROOT_DIR, 'public', 'sw.js');
if (fs.existsSync(swPath)) {
  const swContent = fs.readFileSync(swPath, 'utf8');
  if (!swContent.includes(`senalink-mediapipe-v${pkgVersion}`)) {
    fail(
      `public/sw.js no coincide con la versión instalada de @mediapipe/tasks-vision (${pkgVersion}). Actualiza MEDIAPIPE_CACHE a "senalink-mediapipe-v${pkgVersion}".`
    );
  }
}

console.log(
  `[verify-mediapipe-assets] OK: hand_landmarker.task (${taskBytes.byteLength} bytes), ${expectedFiles.length} archivos WASM y caché SW v${pkgVersion} verificados.`
);
