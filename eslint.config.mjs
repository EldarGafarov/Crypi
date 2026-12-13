// ESLint flat config. Next 16 removed `next lint`, so `npm run lint` runs ESLint directly
// with Next's recommended rules (core-web-vitals).
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';

export default defineConfig([
  ...nextVitals,
  globalIgnores(['.next/**', 'out/**', 'build/**', 'node_modules/**', 'next-env.d.ts']),
]);
