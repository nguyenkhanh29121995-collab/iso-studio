import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
// V95: content-hash cache keys for public helper scripts, build manifest, self-hosted Monaco.
import aewPublicAssets, { aewPreloadRuntime } from './build/aewPublicAssets.mjs';

export default defineConfig({
  plugins: [react(), tailwindcss(), aewPublicAssets(), aewPreloadRuntime()],
  base: '/',
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8080' } },
  build: {
    outDir: '../frontend-dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2400,
    rollupOptions: { output: { manualChunks: { vendor: ['react', 'react-dom', 'jquery'] } } },
  },
});
