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
  preview: {
    host: '127.0.0.1',
    port: 43148,
    strictPort: true,
  },
  optimizeDeps: {
    // Keep OpenCV / ORT out of the pre-bundle so the OMR worker loads cleanly.
    exclude: ['homr-web', 'onnxruntime-web'],
    include: ['homr-web > @techstark/opencv-js'],
  },
  worker: {
    format: 'es',
  },
  build: {
    // VexFlow engraving + optional OMR chunks are large by nature.
    chunkSizeWarningLimit: 2200,
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
  },
})
