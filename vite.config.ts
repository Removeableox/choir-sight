/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Relative assets so GitHub Pages / any subpath / static host works.
  base: './',
  server: {
    host: '127.0.0.1',
    port: 43147,
    strictPort: true,
  },
  build: {
    // VexFlow engraving bundle is large by nature; it is code-split on demand.
    chunkSizeWarningLimit: 1600,
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
})
