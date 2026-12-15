import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = path.resolve(__dirname, '../../..');
const PUBLIC_MEDIAPIPE_DIR = path.join(ROOT_DIR, 'public', 'mediapipe');
const PUBLIC_WASM_DIR = path.join(PUBLIC_MEDIAPIPE_DIR, 'wasm');
const NODE_MODULES_WASM_DIR = path.join(
  ROOT_DIR,
  'node_modules',
  '@mediapipe',
  'tasks-vision',
  'wasm'
);

function sha256(filePath: string): string {
  const raw = fs.readFileSync(filePath);
  // Git on Windows puede convertir LF -> CRLF al hacer checkout de wrappers .js.
  if (filePath.endsWith('.js')) {
    return createHash('sha256').update(raw.toString('utf8').replace(/\r\n/g, '\n')).digest('hex');
  }
  return createHash('sha256').update(raw).digest('hex');
}

describe('Integridad local de MediaPipe en public/mediapipe', () => {
  it('hand_landmarker.task es un archivo binario ZIP válido (no HTML ni puntero Git LFS)', () => {
    const taskPath = path.join(PUBLIC_MEDIAPIPE_DIR, 'hand_landmarker.task');
    expect(fs.existsSync(taskPath)).toBe(true);

    const bytes = fs.readFileSync(taskPath);
    expect(bytes.byteLength).toBeGreaterThan(1_000_000);

    const headText = bytes.subarray(0, 64).toString('utf8');
    expect(headText).not.toMatch(/<!doctype|<html|version https:\/\/git-lfs/i);
    // Los paquetes .task de MediaPipe contienen un archivo ZIP con cabecera PK (\x50\x4b\x03\x04)
    expect(bytes.includes(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
  });

  it('todos los WASM/JS de public/mediapipe/wasm coinciden byte a byte (SHA-256) con @mediapipe/tasks-vision', () => {
    expect(fs.existsSync(NODE_MODULES_WASM_DIR)).toBe(true);
    expect(fs.existsSync(PUBLIC_WASM_DIR)).toBe(true);

    const expectedFiles = fs.readdirSync(NODE_MODULES_WASM_DIR).sort();
    expect(expectedFiles).toEqual(
      expect.arrayContaining([
        'vision_wasm_internal.js',
        'vision_wasm_internal.wasm',
        'vision_wasm_module_internal.js',
        'vision_wasm_module_internal.wasm',
        'vision_wasm_nosimd_internal.js',
        'vision_wasm_nosimd_internal.wasm',
      ])
    );

    const publicFiles = fs.readdirSync(PUBLIC_WASM_DIR).sort();
    expect(publicFiles).toEqual(expectedFiles);

    for (const fileName of expectedFiles) {
      const publicHash = sha256(path.join(PUBLIC_WASM_DIR, fileName));
      const pkgHash = sha256(path.join(NODE_MODULES_WASM_DIR, fileName));
      expect(publicHash, `Hash desincronizado en ${fileName}`).toBe(pkgHash);
    }
  });
});
