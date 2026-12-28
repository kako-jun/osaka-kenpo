import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  // page.tsx を読むテストのため（tsconfig の jsx: preserve のままだと解析できない）
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/tools/**/*.test.js'],
  },
});
