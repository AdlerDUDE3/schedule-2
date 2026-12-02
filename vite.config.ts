import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/schedule-2/',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts'] },
});
