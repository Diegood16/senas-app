import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function mediapipeAssetMiddleware(rootDir: string, baseUrl: string) {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const mountPrefix = `${normalizedBase}mediapipe/`;
  const rootResolved = path.resolve(rootDir);

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url ?? '/';
    const pathname = rawUrl.split('?')[0];
    if (!pathname.startsWith(mountPrefix)) {
      next();
      return;
    }

    const relPath = decodeURIComponent(pathname.slice(mountPrefix.length));
    const candidate = path.resolve(rootResolved, relPath);
    if (!candidate.startsWith(rootResolved + path.sep)) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Forbidden');
      return;
    }

    let stat: fs.Stats | null = null;
    try {
      stat = fs.statSync(candidate);
    } catch {
      stat = null;
    }

    if (!stat || !stat.isFile()) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(`MediaPipe asset not found: ${pathname}`);
      return;
    }

    if (candidate.endsWith('.wasm')) {
      res.setHeader('Content-Type', 'application/wasm');
    } else if (candidate.endsWith('.task')) {
      res.setHeader('Content-Type', 'application/octet-stream');
    } else if (candidate.endsWith('.js') || candidate.endsWith('.mjs')) {
      res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    }
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (req.method === 'HEAD') {
      res.statusCode = 200;
      res.end();
      return;
    }

    res.statusCode = 200;
    fs.createReadStream(candidate).pipe(res);
  };
}

function localMediapipePlugin(): Plugin {
  let base = '/';
  return {
    name: 'senalink-local-mediapipe',
    configResolved(config) {
      base = config.base || '/';
    },
    configureServer(server) {
      const publicMediapipeDir = path.resolve(server.config.publicDir, 'mediapipe');
      server.middlewares.use(mediapipeAssetMiddleware(publicMediapipeDir, base));
    },
    configurePreviewServer(server) {
      const outDir = path.resolve(server.config.root, server.config.build.outDir, 'mediapipe');
      server.middlewares.use(mediapipeAssetMiddleware(outDir, base));
    },
  };
}

function preloadCriticalFontsPlugin(): Plugin {
  let base = '/';
  return {
    name: 'senalink-preload-critical-fonts',
    apply: 'build',
    configResolved(config) {
      base = config.base || '/';
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const normalizedBase = base.endsWith('/') ? base : `${base}/`;
        const criticalPatterns = [
          /figtree-latin-400-normal-.*\.woff2$/,
          /bricolage-grotesque-latin-800-normal-.*\.woff2$/,
        ];
        const tags = [];
        for (const fileName of Object.keys(ctx.bundle)) {
          if (criticalPatterns.some(pattern => pattern.test(fileName))) {
            tags.push({
              tag: 'link',
              attrs: {
                rel: 'preload',
                as: 'font',
                type: 'font/woff2',
                crossorigin: 'anonymous',
                href: `${normalizedBase}${fileName}`,
              },
              injectTo: 'head' as const,
            });
          }
        }
        return tags;
      },
    },
  };
}

function serviceWorkerPrecachePlugin(): Plugin {
  let outDir = 'dist';
  let rootDir = process.cwd();
  let base = '/';
  let shellAssets: string[] = [];

  return {
    name: 'senalink-sw-precache',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
      rootDir = config.root;
      base = config.base || '/';
    },
    generateBundle(_options, bundle) {
      const normalizedBase = base.endsWith('/') ? base : `${base}/`;
      shellAssets = Object.keys(bundle)
        .filter(
          fileName =>
            fileName.startsWith('assets/') &&
            !fileName.includes('vision_bundle') &&
            (fileName.endsWith('.js') || fileName.endsWith('.css') || fileName.endsWith('.woff2'))
        )
        .sort()
        .map(fileName => `${normalizedBase}${fileName}`);
    },
    closeBundle() {
      const swPath = path.resolve(rootDir, outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const buildId = crypto
        .createHash('sha256')
        .update(shellAssets.join('|'))
        .digest('hex')
        .slice(0, 8);
      const original = fs.readFileSync(swPath, 'utf8');
      const updated = original
        .replace("const BUILD_ID = 'dev';", `const BUILD_ID = '${buildId}';`)
        .replace('const BUILD_ASSETS = [];', `const BUILD_ASSETS = ${JSON.stringify(shellAssets)};`);
      fs.writeFileSync(swPath, updated, 'utf8');
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    localMediapipePlugin(),
    preloadCriticalFontsPlugin(),
    serviceWorkerPrecachePlugin(),
  ],
  server: {
    host: true,
    port: 3000,
    strictPort: true,
    open: false,
    allowedHosts: true,
  },
});
