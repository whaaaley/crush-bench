import { defineConfig } from 'vite-plus'
import { codeRules } from './lint.shared.ts'

export default defineConfig({
  fmt: {
    printWidth: 240,
    semi: false,
    singleQuote: true,
    ignorePatterns: ['package.json', '.canon-shared/**', 'pnpm-lock.yaml', 'results.json'],
  },
  lint: {
    plugins: ['typescript', 'unicorn', 'oxc', 'import', 'promise'],
    options: { typeAware: true },
    categories: { perf: 'error' },
    rules: {
      ...codeRules,
    },
    overrides: [
      // These are copied into another project and import from there, so their types are unknown here.
      { files: ['workloads/**'], rules: { 'typescript/no-unsafe-call': 'off' } },
    ],
  },
  test: {
    include: ['src/**/*.test.ts'],
    coverage: { provider: 'istanbul', include: ['src/**/*.ts'], reporter: ['text-summary', 'lcov'] },
  },
})
