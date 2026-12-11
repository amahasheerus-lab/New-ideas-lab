import {defineConfig} from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // The physics runs are CPU-bound; one test file per worker keeps them parallel.
    pool: 'forks',
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
