import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          jszip: ['jszip'],
          lucide: ['lucide']
        }
      }
    }
  },
  server: {
    port: 5173,
    host: true
  }
});
