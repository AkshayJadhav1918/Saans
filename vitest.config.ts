import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    testTimeout: 30000,
    hookTimeout: 30000,
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main.tsx',
        'src/**/__tests__/**',
        '**/*.test.{ts,tsx}',
        'src/**/types.ts',
        'src/**/*.types.ts',
        'src/shared/props.ts',
        'src/shared/index.ts',
        'src/exports/index.ts',
        'src/**/*.d.ts',
        'src/ai/port.ts',
      ],
      thresholds: {
        lines: 95,
        functions: 95,
        branches: 87,
        statements: 95,
      },
    },
  },
});
