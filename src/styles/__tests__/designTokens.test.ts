import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PALETTE_CLASS_RE =
  /\b(?:bg|text|border|ring|from|via|to|fill|stroke|outline|placeholder|decoration|divide|shadow)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d{2,3})?(?:\/\d+)?\b/g;

const LITERAL_COLOR_RE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(\s*\d+/g;
const GRADIENT_RE = /\bbg-gradient-to-|\b(?:linear|radial|conic)-gradient\(/g;

function walkSrc(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      results.push(...walkSrc(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      if (full.endsWith(path.join('styles', 'tokens.css'))) continue;
      results.push(full);
    }
  }
  return results;
}

describe('Candado anti-regresión de paleta y tokens', () => {
  const srcRoot = path.resolve(process.cwd(), 'src');
  const files = walkSrc(srcRoot);

  it('no contiene clases de paleta por defecto de Tailwind (sky, slate, amber, white, black, etc.)', () => {
    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const matches = content.match(PALETTE_CLASS_RE);
      if (matches) {
        violations.push(`${path.relative(process.cwd(), file)}: ${matches.join(', ')}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('no contiene colores hex, rgb() o hsl() literales fuera de src/styles/tokens.css', () => {
    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const stripped = content.replace(/rgb\(var\(--[a-z-]+\)(?:\s*\/\s*[^)]+)?\)/g, '');
      const matches = stripped.match(LITERAL_COLOR_RE);
      if (matches) {
        violations.push(`${path.relative(process.cwd(), file)}: ${matches.join(', ')}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('no contiene gradientes decorativos en src/', () => {
    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const matches = content.match(GRADIENT_RE);
      if (matches) {
        violations.push(`${path.relative(process.cwd(), file)}: ${matches.join(', ')}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
