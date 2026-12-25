import angular from '@analogjs/vite-plugin-angular';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [angular({ tsconfig: 'tsconfig.json', liveReload: false })],
  resolve: { dedupe: ['three'] },
  worker: { format: 'es' },
  server: { port: 5325, strictPort: true },
  preview: { port: 5325, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
