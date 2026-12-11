import { defineConfig } from 'vitest/config'

// The library's specs, the Amiga tools' specs and each game's own (examples/<game>/vitest.config.ts)
export default defineConfig({
  test: {
    restoreMocks: true,
    projects: [
      { test: { name: 'tenkai', include: ['spec/**/*[sS]pec.ts'], exclude: ['spec/browser/**'], setupFiles: ['spec/helpers/globals.ts'], restoreMocks: true } },
      'tools/amiga/vitest.config.ts',
      'examples/*/vitest.config.ts'
    ],
    coverage: { provider: 'v8', include: ['index.ts', 'server.ts', 'lib/**'], reporter: ['text-summary', 'lcov'] }
  }
})
