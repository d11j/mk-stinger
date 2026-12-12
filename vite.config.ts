import { defineConfig } from 'vite';

export default defineConfig({
  base: '/mk-stinger/',
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: 'es2022',
  },
});
