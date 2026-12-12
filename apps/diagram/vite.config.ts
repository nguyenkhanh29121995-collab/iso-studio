/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import pkg from './package.json';

/** dist/precache.json: every file of the build (no source maps) — the service worker (public/sw.js)
 *  stores them all at install, so the whole app works offline, not only the parts already opened. */
/** Iso Studio builds this app under /diagram/: `vite build --mode studio` (npm run build:studio) reads
 *  .env.studio (VITE_API_URL=/diagram, VITE_STUDIO=1). The standalone build keeps "/". */
const STUDIO_MODE = process.argv.includes('studio') && process.argv.some((a, i) => a === '--mode' && process.argv[i + 1] === 'studio');
const BASE = process.env.ISODRAW_BASE || (STUDIO_MODE ? '/diagram/' : '/');

const precacheList = (): Plugin => ({
  name: 'isodraw-precache',
  apply: 'build',
  generateBundle(_options, bundle) {
    const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.endsWith('.html')).map((f) => BASE + f);
    files.push(...['fonts/inter-400.woff', 'fonts/inter-500.woff', 'fonts/inter-600.woff', 'fonts/inter-700.woff', 'icon-512.png', 'icon-maskable.png'].map((f) => BASE + f));
    this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify({ version: pkg.version, files }) });
  }
});

export default defineConfig({
  base: BASE,
  plugins: [react(), precacheList()],
  // shown in browser-error reports (Admin → Audit log) so an error can be matched to a release
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  worker: { format: 'es' },
  // the API (server/) runs on :8787; same-origin in dev so the session cookie just works
  server: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false, ws: true } } },
  build: {
    // 'hidden': the maps are still written (to read a reported stack trace) but no file points to them, and the
    // gateway does not serve *.map unless STUDIO_PUBLIC_SOURCEMAPS=1
    target: 'es2022', sourcemap: 'hidden', chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        // libraries in their own files: they change far less often than the app, so a release
        // re-downloads only the app chunk, and the browser fetches them in parallel
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/]three[\\/]/.test(id)) return 'vendor-three';
          if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
          if (/[\\/](dexie)[\\/]/.test(id)) return 'vendor-dexie';
          if (/[\\/](yjs|y-protocols|lib0)[\\/]/.test(id)) return 'vendor-yjs';
          return undefined;
        },
      },
    },
  },
  test: { environment: 'node', include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'] }
});
