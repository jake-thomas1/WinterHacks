import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Amplify's backend CLI pulls in React 18, which npm hoists to the repo root where Recharts
    // would pick it up. Force one React (the app's 19) everywhere.
    dedupe: ['react', 'react-dom'],
    alias: {
      // Use the estimator's TypeScript source directly (no separate build step in dev).
      '@caw/estimator': fileURLToPath(new URL('../../packages/estimator/src/index.ts', import.meta.url)),
    },
  },
  // The lazy Recharts chunk is ~565 kB (164 kB gzip); the first-paint bundle is ~270 kB.
  build: { chunkSizeWarningLimit: 700 },
  server: { host: true },
});
