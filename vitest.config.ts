import { defineConfig } from 'vitest/config'

// The library's specs, the Amiga tools' specs and each game's own (examples/<game>/vitest.config.ts)
export default defineConfig({
  test: {
    restoreMocks: true,
    projects: [
      { test: { name: 'tenkai', include: ['spec/**/*[sS]pec.js'], setupFiles: ['spec/helpers/globals.js'], restoreMocks: true } },
      'tools/amiga/vitest.config.ts',
      'examples/*/vitest.config.ts'
    ],
    coverage: { provider: 'v8', include: ['index.js', 'server.js', 'lib/**'], reporter: ['text-summary', 'lcov'] }
  }
})
