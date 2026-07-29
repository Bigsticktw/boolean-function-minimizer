import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/boolean-function-minimizer/',
  test: {
    environment: 'node',
    include: ['tests/{unit,property,regression}/**/*.test.ts'],
    coverage: {
      reporter: ['text', 'json-summary'],
      include: ['src/core/**/*.ts']
    }
  }
});
