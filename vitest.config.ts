import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    watch: false
  },
  ssr: {
    // @annotorious/core-image includes compiled Solid components, which
    // only load against Solid's browser build
    resolve: {
      conditions: ['development', 'browser'],
      externalConditions: ['development', 'browser']
    }
  }
});
