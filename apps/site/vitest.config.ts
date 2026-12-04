import { defineConfig } from 'vitest/config';
import { defaultClientConditions, defaultServerConditions } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  // The tests link story sources at a stand-in commit, so they need no Git checkout.
  define: { 'import.meta.env.VITE_SOURCE_REVISION': JSON.stringify('0'.repeat(40)) },
  resolve: { conditions: ['@borrowdale/source', ...defaultClientConditions] },
  ssr: { resolve: { conditions: ['@borrowdale/source', ...defaultServerConditions] } },
  test: { name: 'site', include: ['test/**/*.test.ts'] },
});
