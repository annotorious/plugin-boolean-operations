import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    open: '/playground/index.html'
  },
  build: {
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: 'index'
    },
    rollupOptions: {
      external: ['@annotorious/core', '@annotorious/core-image', 'polyclip-ts']
    },
    sourcemap: true
  }
});
