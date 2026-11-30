
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const coi = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [react()],
  server: { headers: coi, host: true },
  preview: { headers: coi, port: 4173 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
