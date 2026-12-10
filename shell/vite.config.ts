import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/* The shell is served at "/" by the gateway; its files live under /_shell/ so they never collide with the
 * API workspace, which keeps the rest of the root (/api, /assets, its helper scripts).
 * `npm run dev` serves the shell with hot reload and sends everything else to a running gateway (:8080). */
const GATEWAY = process.env.STUDIO_GATEWAY || 'http://127.0.0.1:8080';
export default defineConfig({
  plugins: [react()],
  base: '/',
  build: { outDir: 'dist', assetsDir: '_shell', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 600 },
  server: {
    port: 5170,
    proxy: {
      '/api': GATEWAY, '/app': GATEWAY, '/assets': GATEWAY, '/monaco': GATEWAY, '/mock': GATEWAY, '/healthz': GATEWAY,
      '/diagram': { target: GATEWAY, ws: true },
      '^/[\\w.-]+\\.(js|webp|html)$': GATEWAY,
    },
  },
});
